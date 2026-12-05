// budget-plaid-worker v0.3.0
//
// Plain ES module, no imports, no build step. Paste this whole file into
// Cloudflare > Workers & Pages > budget-plaid-worker > Edit code, then Deploy.
//
// Bindings and settings it expects:
//   PLAID_ITEMS     KV namespace binding
//   PLAID_CLIENT_ID secret
//   PLAID_SECRET    secret
//   PLAID_ENV       "production" or "sandbox"
//   ALLOWED_USERS   comma-separated Gmail addresses. The first one is the admin.
//
// Cron trigger: 0 8 * * * (UTC), syncs every user's banks once a night.

const WORKER_VERSION = "0.3.0";
const GOOGLE_CLIENT_ID = "803010094338-5deiv8s131d8m5qjr12pqt6kcod01msp.apps.googleusercontent.com";
const ALLOWED_ORIGINS = ["https://tellezmedia.github.io", "https://budget.tellez.me"];
const SLOT_LIMIT = 10;
const SLOTS_START = 2; // PNC and Chime were linked before v0.3.0
const RESOLVED_MAX = 3000;
const AUTH_CACHE_SECONDS = 300;
const LASTSEEN_THROTTLE_MS = 10 * 60 * 1000;
const MIGRATION_KEY = "migrated:v0.3.0";

/* ============================================================
   Plaid
   ============================================================ */

function plaidBaseUrl(env) {
  return env.PLAID_ENV === "production" ? "https://production.plaid.com" : "https://sandbox.plaid.com";
}

async function plaidFetch(env, path, body) {
  const res = await fetch(`${plaidBaseUrl(env)}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: env.PLAID_CLIENT_ID,
      secret: env.PLAID_SECRET,
      ...body
    })
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error_message || "Plaid API error");
    err.plaid = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

// New Item. Uses the caller's Google ID as Plaid's user id.
async function createLinkToken(env, sub) {
  return plaidFetch(env, "/link/token/create", {
    user: { client_user_id: sub },
    client_name: "Budget",
    products: ["transactions"],
    country_codes: ["US"],
    language: "en"
  });
}

// Update mode. Passing access_token reconnects an existing Item and never
// creates a new one, so it does not use a connection slot.
async function createUpdateLinkToken(env, sub, accessToken) {
  return plaidFetch(env, "/link/token/create", {
    user: { client_user_id: sub },
    client_name: "Budget",
    country_codes: ["US"],
    language: "en",
    access_token: accessToken
  });
}

async function exchangePublicToken(env, publicToken) {
  return plaidFetch(env, "/item/public_token/exchange", { public_token: publicToken });
}

async function syncTransactions(env, accessToken, cursor) {
  let added = [];
  let modified = [];
  let removed = [];
  let nextCursor = cursor || null;
  let hasMore = true;
  while (hasMore) {
    const data = await plaidFetch(env, "/transactions/sync", {
      access_token: accessToken,
      cursor: nextCursor
    });
    added = added.concat(data.added);
    modified = modified.concat(data.modified);
    removed = removed.concat(data.removed);
    nextCursor = data.next_cursor;
    hasMore = data.has_more;
  }
  return { added, modified, removed, cursor: nextCursor };
}

async function getAccounts(env, accessToken) {
  const data = await plaidFetch(env, "/accounts/get", { access_token: accessToken });
  return data.accounts;
}

async function getBalances(env, accessToken) {
  const data = await plaidFetch(env, "/accounts/balance/get", { access_token: accessToken });
  return data.accounts;
}

async function removeItem(env, accessToken) {
  return plaidFetch(env, "/item/remove", { access_token: accessToken });
}

/* ============================================================
   HTTP helpers and CORS
   ============================================================ */

function corsHeaders(origin) {
  const h = {
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin"
  };
  if (origin && ALLOWED_ORIGINS.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) }
  });
}

async function readJson(request) {
  try { return await request.json(); } catch (e) { return {}; }
}

/* ============================================================
   Auth: Google access token -> { sub, email }
   ============================================================ */

const memAuth = new Map(); // sha256(token) -> { sub, email, exp }

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function verifyGoogleToken(request, env) {
  const header = request.headers.get("Authorization") || "";
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const token = m[1].trim();
  if (!token) return null;

  const hash = await sha256Hex(token);
  const now = Date.now();

  const mem = memAuth.get(hash);
  if (mem && mem.exp > now) return { sub: mem.sub, email: mem.email };
  if (mem) memAuth.delete(hash);

  const cached = await env.PLAID_ITEMS.get(`auth:${hash}`);
  if (cached) {
    const id = JSON.parse(cached);
    memAuth.set(hash, { ...id, exp: now + AUTH_CACHE_SECONDS * 1000 });
    return id;
  }

  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`);
  if (!res.ok) return null;
  const info = await res.json();
  if (info.aud !== GOOGLE_CLIENT_ID && info.azp !== GOOGLE_CLIENT_ID) return null;
  if (!info.email || String(info.email_verified) !== "true") return null;
  if (!info.sub) return null;

  const id = { sub: String(info.sub), email: String(info.email).toLowerCase() };
  const tokenLeft = parseInt(info.expires_in, 10) || AUTH_CACHE_SECONDS;
  const ttl = Math.min(AUTH_CACHE_SECONDS, tokenLeft);
  memAuth.set(hash, { ...id, exp: now + ttl * 1000 });
  if (ttl >= 60) {
    await env.PLAID_ITEMS.put(`auth:${hash}`, JSON.stringify(id), { expirationTtl: ttl });
  }
  if (memAuth.size > 500) {
    for (const [k, v] of memAuth) if (v.exp <= now) memAuth.delete(k);
  }
  return id;
}

function allowedUsers(env) {
  return String(env.ALLOWED_USERS || "")
    .split(",")
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
}

function isAdminEmail(env, email) {
  const list = allowedUsers(env);
  return list.length > 0 && list[0] === email;
}

/* ============================================================
   Per-user storage
   ============================================================ */

const k = {
  item: (sub, itemId) => `u:${sub}:item:${itemId}`,
  itemPrefix: (sub) => `u:${sub}:item:`,
  pending: (sub) => `u:${sub}:pending`,
  mode: (sub) => `u:${sub}:mode`,
  resolved: (sub) => `u:${sub}:resolved`,
  lastseen: (sub) => `u:${sub}:lastseen`
};

async function listAllKeys(env, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await env.PLAID_ITEMS.list({ prefix, cursor });
    out.push(...page.keys);
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out;
}

async function getJson(env, key, fallback) {
  const raw = await env.PLAID_ITEMS.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}

async function getUsers(env) {
  return getJson(env, "users", []);
}

async function getPending(env, sub) {
  return getJson(env, k.pending(sub), []);
}

async function setPending(env, sub, list) {
  await env.PLAID_ITEMS.put(k.pending(sub), JSON.stringify(list));
}

async function getResolved(env, sub) {
  return getJson(env, k.resolved(sub), []);
}

async function addResolved(env, sub, txnIds) {
  if (!txnIds.length) return;
  const list = await getResolved(env, sub);
  const seen = new Set(list);
  for (const id of txnIds) {
    if (id && !seen.has(id)) { list.push(id); seen.add(id); }
  }
  await env.PLAID_ITEMS.put(k.resolved(sub), JSON.stringify(list.slice(-RESOLVED_MAX)));
}

async function getMode(env, sub) {
  const mode = await env.PLAID_ITEMS.get(k.mode(sub));
  return mode === "auto" ? "auto" : "review";
}

async function getSlotsUsed(env) {
  const raw = await env.PLAID_ITEMS.get("slots:used");
  if (raw === null) {
    await env.PLAID_ITEMS.put("slots:used", String(SLOTS_START));
    return SLOTS_START;
  }
  return parseInt(raw, 10) || 0;
}

async function bumpSlotsUsed(env) {
  const used = (await getSlotsUsed(env)) + 1;
  await env.PLAID_ITEMS.put("slots:used", String(used));
  return used;
}

/* ============================================================
   Activity (last seen) and the users list
   ============================================================ */

const memLastSeen = new Map(); // sub -> ms of last write

async function touchUser(env, id) {
  const now = Date.now();
  const last = memLastSeen.get(id.sub) || 0;
  if (now - last < LASTSEEN_THROTTLE_MS) return;

  const stored = await env.PLAID_ITEMS.get(k.lastseen(id.sub));
  const storedMs = stored ? Date.parse(stored) || 0 : 0;
  if (now - storedMs >= LASTSEEN_THROTTLE_MS) {
    await env.PLAID_ITEMS.put(k.lastseen(id.sub), new Date(now).toISOString());
    memLastSeen.set(id.sub, now);
  } else {
    memLastSeen.set(id.sub, storedMs);
  }

  const users = await getUsers(env);
  const existing = users.find(u => u.sub === id.sub);
  if (!existing) {
    users.push({ sub: id.sub, email: id.email });
    await env.PLAID_ITEMS.put("users", JSON.stringify(users));
  } else if (existing.email !== id.email) {
    existing.email = id.email;
    await env.PLAID_ITEMS.put("users", JSON.stringify(users));
  }
}

/* ============================================================
   One-time migration from v0.2 (single user) keys
   ============================================================ */

let migrationChecked = false;

async function migrateLegacy(env, adminSub) {
  if (migrationChecked) return;
  if (await env.PLAID_ITEMS.get(MIGRATION_KEY)) { migrationChecked = true; return; }

  // Move each legacy item:<id> record to u:<admin sub>:item:<id>. The record
  // is copied byte for byte, so the access token and sync cursor carry over.
  // No Plaid calls happen here, so no Items are created or removed.
  const legacy = await listAllKeys(env, "item:");
  for (const key of legacy) {
    const raw = await env.PLAID_ITEMS.get(key.name);
    if (!raw) continue;
    const itemId = key.name.slice("item:".length);
    const dest = k.item(adminSub, itemId);
    await env.PLAID_ITEMS.put(dest, raw);
    const check = await env.PLAID_ITEMS.get(dest);
    if (check === raw) await env.PLAID_ITEMS.delete(key.name);
  }

  // Tony already cleared the old queue and mode.
  await env.PLAID_ITEMS.delete("pending");
  await env.PLAID_ITEMS.delete("mode");

  await getSlotsUsed(env); // makes sure slots:used exists (starts at 2)
  await env.PLAID_ITEMS.put(MIGRATION_KEY, new Date().toISOString());
  migrationChecked = true;
}

/* ============================================================
   Sync
   ============================================================ */

function errorInfo(err) {
  return {
    code: (err.plaid && err.plaid.error_code) || null,
    type: (err.plaid && err.plaid.error_type) || null,
    message: err.message || "Unknown error"
  };
}

function toPendingEntry(t, itemId, record) {
  const acct = (record.accounts || []).find(a => a.account_id === t.account_id);
  const pfc = t.personal_finance_category || null;
  return {
    id: crypto.randomUUID(),
    plaid_transaction_id: t.transaction_id,
    item_id: itemId,
    account_id: t.account_id,
    date: t.date,
    merchant: t.merchant_name || t.name,
    name: t.name || "",
    // Plaid: positive = money out, negative = money in
    amount: t.amount,
    category: (pfc && (pfc.detailed || pfc.primary)) || "",
    pfc_primary: (pfc && pfc.primary) || "",
    pfc_detailed: (pfc && pfc.detailed) || "",
    budget_account: acct ? acct.budget_account : null,
    account_label: acct ? acct.name : record.nickname
  };
}

async function syncUser(env, sub) {
  const itemKeys = await listAllKeys(env, k.itemPrefix(sub));
  const pending = await getPending(env, sub);
  const resolved = new Set(await getResolved(env, sub));
  const results = [];

  for (const key of itemKeys) {
    const itemId = key.name.slice(k.itemPrefix(sub).length);
    const record = JSON.parse(await env.PLAID_ITEMS.get(key.name));
    const now = new Date().toISOString();
    try {
      const { added, modified, removed, cursor } = await syncTransactions(env, record.access_token, record.cursor);

      // Plaid took these back. Drop any that are still waiting in the queue.
      let droppedCount = 0;
      const removedIds = new Set((removed || []).map(r => r.transaction_id));
      for (let i = pending.length - 1; i >= 0; i--) {
        if (removedIds.has(pending[i].plaid_transaction_id)) { pending.splice(i, 1); droppedCount++; }
      }

      let queuedCount = 0;
      const cutoff = record.sync_from || "0000-00-00";
      for (const t of [...added, ...modified]) {
        if (t.pending) continue;
        if (t.date < cutoff) continue;
        if (resolved.has(t.transaction_id)) continue; // already approved or rejected, never re-import
        const entry = toPendingEntry(t, itemId, record);
        const idx = pending.findIndex(p => p.plaid_transaction_id === t.transaction_id);
        if (idx >= 0) {
          // A modified transaction still in the queue: refresh it in place, keep its queue id.
          pending[idx] = { ...entry, id: pending[idx].id };
          continue;
        }
        pending.push(entry);
        queuedCount++;
      }

      record.cursor = cursor;
      record.last_synced = now;
      record.last_sync_at = now;
      record.last_sync_ok = true;
      record.last_error = null;
      await env.PLAID_ITEMS.put(key.name, JSON.stringify(record));
      results.push({ item_id: itemId, queued: queuedCount, dropped: droppedCount, ok: true });
    } catch (err) {
      record.last_sync_at = now;
      record.last_sync_ok = false;
      record.last_error = errorInfo(err);
      await env.PLAID_ITEMS.put(key.name, JSON.stringify(record));
      results.push({ item_id: itemId, ok: false, error: err.message, error_code: record.last_error.code });
    }
  }

  await setPending(env, sub, pending);
  return results;
}

async function syncAllUsers(env) {
  const users = await getUsers(env);
  const out = [];
  for (const u of users) {
    try {
      out.push({ sub: u.sub, results: await syncUser(env, u.sub) });
    } catch (err) {
      out.push({ sub: u.sub, error: err.message });
    }
  }
  return out;
}

/* ============================================================
   Routes
   ============================================================ */

async function loadOwnedItem(env, sub, itemId) {
  const raw = await env.PLAID_ITEMS.get(k.item(sub, itemId));
  return raw ? JSON.parse(raw) : null;
}

function publicItem(itemId, r) {
  return {
    item_id: itemId,
    nickname: r.nickname,
    created_at: r.created_at || null,
    sync_from: r.sync_from || null,
    last_synced: r.last_synced || null,
    last_sync_at: r.last_sync_at || r.last_synced || null,
    last_sync_ok: r.last_sync_ok === undefined ? null : r.last_sync_ok,
    last_error: r.last_error || null,
    accounts: (r.accounts || []).map(a => ({
      account_id: a.account_id,
      name: a.name,
      mask: a.mask,
      type: a.type || null,
      subtype: a.subtype || null,
      budget_account: a.budget_account || null
    }))
  };
}

async function handle(request, env, id, isAdmin, origin) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;
  const sub = id.sub;
  const itemRoute = path.match(/^\/api\/plaid\/items\/([^/]+)(?:\/([a-z-]+))?$/);

  if (path === "/api/me" && method === "GET") {
    return json({ email: id.email, isAdmin, version: WORKER_VERSION }, 200, origin);
  }

  if (path === "/api/admin/activity" && method === "GET") {
    if (!isAdmin) return json({ error: "forbidden" }, 403, origin);
    const users = await getUsers(env);
    const activity = [];
    for (const email of allowedUsers(env)) {
      const u = users.find(x => x.email === email);
      const lastSeen = u ? await env.PLAID_ITEMS.get(k.lastseen(u.sub)) : null;
      activity.push({ email, last_seen: lastSeen || null });
    }
    return json({ users: activity }, 200, origin);
  }

  if (path === "/api/plaid/slots" && method === "GET") {
    return json({ used: await getSlotsUsed(env), limit: SLOT_LIMIT }, 200, origin);
  }

  if (path === "/api/plaid/link-token" && method === "POST") {
    const used = await getSlotsUsed(env);
    if (used >= SLOT_LIMIT) {
      return json({ error: "All " + SLOT_LIMIT + " bank connections have been used.", error_code: "NO_SLOTS_LEFT" }, 409, origin);
    }
    const data = await createLinkToken(env, sub);
    return json({ link_token: data.link_token }, 200, origin);
  }

  if (path === "/api/plaid/exchange" && method === "POST") {
    const { public_token, nickname } = await readJson(request);
    if (!public_token) return json({ error: "public_token is required" }, 400, origin);
    const exch = await exchangePublicToken(env, public_token);
    // The Item now exists at Plaid, so it counts against the limit for good.
    const used = await bumpSlotsUsed(env);
    const accounts = await getAccounts(env, exch.access_token);
    const record = {
      access_token: exch.access_token,
      cursor: null,
      nickname: nickname || "Linked account",
      created_at: new Date().toISOString(),
      // Only transactions dated on or after this get surfaced, so linking an
      // account does not dump years of history into the queue.
      sync_from: new Date().toISOString().slice(0, 10),
      accounts: accounts.map(a => ({
        account_id: a.account_id,
        name: a.name,
        mask: a.mask,
        type: a.type,
        subtype: a.subtype,
        budget_account: null
      }))
    };
    await env.PLAID_ITEMS.put(k.item(sub, exch.item_id), JSON.stringify(record));
    return json({
      item_id: exch.item_id,
      slots_used: used,
      accounts: record.accounts.map(a => ({ account_id: a.account_id, name: a.name, mask: a.mask, type: a.type, subtype: a.subtype }))
    }, 200, origin);
  }

  if (path === "/api/plaid/items" && method === "GET") {
    const keys = await listAllKeys(env, k.itemPrefix(sub));
    const items = [];
    for (const key of keys) {
      const r = JSON.parse(await env.PLAID_ITEMS.get(key.name));
      items.push(publicItem(key.name.slice(k.itemPrefix(sub).length), r));
    }
    return json({ items }, 200, origin);
  }

  if (itemRoute) {
    const itemId = decodeURIComponent(itemRoute[1]);
    const action = itemRoute[2] || "";
    const record = await loadOwnedItem(env, sub, itemId);

    if (action === "" && method === "DELETE") {
      // Only the caller's own items are ever looked up, so another user's
      // item id simply is not found here.
      if (record) {
        await removeItem(env, record.access_token);
        await env.PLAID_ITEMS.delete(k.item(sub, itemId));
        const pending = await getPending(env, sub);
        const left = pending.filter(p => p.item_id !== itemId);
        if (left.length !== pending.length) await setPending(env, sub, left);
      }
      return json({ ok: true }, 200, origin);
    }

    if (!record) return json({ error: "unknown item" }, 404, origin);

    if (action === "map" && method === "POST") {
      const { account_id, budget_account } = await readJson(request);
      const acct = (record.accounts || []).find(a => a.account_id === account_id);
      if (!acct) return json({ error: "unknown account_id" }, 404, origin);
      acct.budget_account = budget_account;
      await env.PLAID_ITEMS.put(k.item(sub, itemId), JSON.stringify(record));
      return json({ ok: true }, 200, origin);
    }

    if (action === "cutoff" && method === "POST") {
      const { date } = await readJson(request);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return json({ error: "date must be YYYY-MM-DD" }, 400, origin);
      record.sync_from = date;
      await env.PLAID_ITEMS.put(k.item(sub, itemId), JSON.stringify(record));
      return json({ ok: true, sync_from: date }, 200, origin);
    }

    if (action === "link-token" && method === "POST") {
      const data = await createUpdateLinkToken(env, sub, record.access_token);
      return json({ link_token: data.link_token }, 200, origin);
    }

    if (action === "balances" && method === "GET") {
      const accounts = await getBalances(env, record.access_token);
      return json({
        accounts: accounts.map(a => ({
          account_id: a.account_id,
          name: a.name,
          mask: a.mask,
          type: a.type,
          subtype: a.subtype,
          current: a.balances ? a.balances.current : null,
          available: a.balances ? a.balances.available : null,
          iso_currency_code: a.balances ? a.balances.iso_currency_code : null
        }))
      }, 200, origin);
    }
  }

  if (path === "/api/plaid/sync" && method === "POST") {
    return json({ results: await syncUser(env, sub) }, 200, origin);
  }

  if (path === "/api/plaid/pending" && method === "GET") {
    return json({ pending: await getPending(env, sub), mode: await getMode(env, sub) }, 200, origin);
  }

  if (path === "/api/plaid/pending/resolve" && method === "POST") {
    const { ids } = await readJson(request);
    const idSet = new Set(Array.isArray(ids) ? ids : []);
    const pending = await getPending(env, sub);
    const done = pending.filter(p => idSet.has(p.id));
    const remaining = pending.filter(p => !idSet.has(p.id));
    await addResolved(env, sub, done.map(p => p.plaid_transaction_id));
    await setPending(env, sub, remaining);
    return json({ ok: true, remaining: remaining.length }, 200, origin);
  }

  if (path === "/api/plaid/mode" && method === "GET") {
    return json({ mode: await getMode(env, sub) }, 200, origin);
  }

  if (path === "/api/plaid/mode" && method === "POST") {
    const { mode } = await readJson(request);
    if (mode !== "auto" && mode !== "review") return json({ error: "mode must be 'auto' or 'review'" }, 400, origin);
    await env.PLAID_ITEMS.put(k.mode(sub), mode);
    return json({ ok: true, mode }, 200, origin);
  }

  return json({ error: "not found" }, 404, origin);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin");

    // Browsers always send Origin on cross-site calls. Refuse any site that
    // is not the Budget app.
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return new Response(JSON.stringify({ error: "origin not allowed" }), {
        status: 403,
        headers: { "Content-Type": "application/json", "Vary": "Origin" }
      });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    try {
      const id = await verifyGoogleToken(request, env);
      if (!id) return json({ error: "unauthorized" }, 401, origin);

      const allowed = allowedUsers(env);
      if (!allowed.includes(id.email)) {
        return json({ error: "not_allowed", message: "Bank sync is not enabled for this account." }, 403, origin);
      }
      const isAdmin = isAdminEmail(env, id.email);

      if (isAdmin) await migrateLegacy(env, id.sub);
      const touch = touchUser(env, id);
      if (ctx && ctx.waitUntil) ctx.waitUntil(touch); else await touch;

      return await handle(request, env, id, isAdmin, origin);
    } catch (err) {
      return json({
        error: err.message || "Server error",
        error_code: (err.plaid && err.plaid.error_code) || null
      }, err.status && err.status >= 400 && err.status < 600 ? 502 : 500, origin);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(syncAllUsers(env));
  }
};
