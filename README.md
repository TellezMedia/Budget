# Budget

A personal budgeting app in a single HTML file. Each person signs in with Google and gets their own Google Sheet ("Budget App Data") in their own Drive. Bank sync runs through a small Cloudflare Worker that talks to Plaid.

- **App:** `index.html`, hosted on GitHub Pages at https://budget.tellez.me (also https://tellezmedia.github.io/Budget)
- **Bank sync Worker:** `worker/index.js` (`budget-plaid-worker`), Cloudflare Workers + KV
- **Current version:** app v3.6.0-beta, Worker v0.3.0

## What it does

- **Budget:** account balances, income, recurring charges, category cards, savings goals, and monthly history. Each person picks one of two styles:
  - **Plan vs. actual:** compares spending against a monthly plan for each category.
  - **Zero-based:** gives every dollar of this month's income a job until "Left to assign" reaches $0.
- **Bill Tracking:** recurring charges and debts, with payments and scheduled payments.
- **Register:** expenses, deposits, and transfers. Deposits have a source (Paycheck, Grant, Loan, Other). Grants and loans can be spread across a semester.
- **Tips** (optional): shift log, cash on hand, cash deposits, running totals, and stats.
- **Bank sync:** connect banks with Plaid. New transactions land in a review queue, or are added automatically. The app handles:
  - transfer pairs between your own accounts
  - Chime round-ups
  - possible duplicates of entries you typed in yourself
  - matching recurring bills
  - categories, including rules it learns from you
- **Guided setup:** an 11-step wizard for new users that can be resumed or run again from Settings.

## Where data lives

| What | Where |
|---|---|
| Budget data | The signed-in user's own Google Sheet. Nobody else can see it. |
| Plaid access tokens, sync cursors, review queue | Cloudflare KV, filed under each user's Google ID (`u:<sub>:...`). |
| Who may use bank sync | The `ALLOWED_USERS` Worker variable. The first email is the admin. |

The page itself holds no secrets. Every Worker call sends the user's Google access token, and the Worker checks it with Google before doing anything.

### Sheet tabs

Existing tabs keep their columns in the same order. v3.6.0 adds `Source` at the end of Register, plus these tabs (created automatically on next sign-in):

| Tab | Columns |
|---|---|
| Tips | Date, Shift, Hours, Cash, Card, TipOut, Sales, Employer, Notes |
| CashDeposits | Date, Amount, Account |
| Payouts | Type, Amount, ExpectedDate, Received, ReceivedDate |
| Allotments | Source, TotalAmount, StartMonth, Months, MonthlyAmount |
| Goals | Name, Target, Monthly, Saved |
| BudgetMonths | Month, Category, Assigned |
| MerchantRules | Merchant, Category |
| PlaidMap | PlaidAccountId, AppAccount |

Meta keys: SetupDate, FirstName, SetupProgress, SchoolName, EarnsTips, TipEmployer, DefaultTipOut, CountCashOnHand, BudgetStyle, PlaidMode.

## Plaid limits

The app is on Plaid's free Trial plan in Production:

- **10 bank connections (Items) total, ever.** Removing a bank does not give its slot back. Settings shows "Bank connections used: X of 10". The app asks before every new connection and warns harder when fewer than 3 are left.
- **Reconnect does not use a slot.** When a bank needs you to log in again, Reconnect uses Plaid's update mode, which reuses the existing connection.
- **Live balances are a separate, per-call Plaid product.** The app only asks for them when you choose "Set the app balance from the bank" or "Use bank balance". It never checks in the background.

## Deploy

### 1. Worker

Either:

- Cloudflare dashboard > Workers & Pages > budget-plaid-worker > Edit code. Replace everything with `worker/index.js`, then Deploy.
- Or from the `worker/` folder: put the PLAID_ITEMS namespace ID in `wrangler.toml`, then run:

```bash
wrangler deploy
```

`keep_vars = true` in `wrangler.toml` keeps the variables set in the dashboard.

### 2. Worker variable

Cloudflare > budget-plaid-worker > Settings > Variables and Secrets > Add:

- Type: Text
- Name: `ALLOWED_USERS`
- Value: Tony's Gmail, then his daughter's Gmail, comma-separated. Tony's goes first, because the first email is the admin.

These should already exist and stay as they are: `PLAID_CLIENT_ID` (secret), `PLAID_SECRET` (secret), `PLAID_ENV` = `production`, the `PLAID_ITEMS` KV binding, and the cron trigger `0 8 * * *`.

### 3. Google Cloud Console

APIs & Services for OAuth client `803010094338-5deiv8s131d8m5qjr12pqt6kcod01msp`:

1. If the OAuth consent screen is in Testing, add the daughter's Gmail under Audience > Test users.
2. Under Data Access (scopes), confirm `.../auth/userinfo.email` is listed. Add it if not.
3. Under Clients > the web client > Authorized JavaScript origins, confirm both `https://budget.tellez.me` and `https://tellezmedia.github.io` are there.

### 4. App to the sandbox

Copy `index.html` into the Budget-Sandbox repo, push, and test at https://tellezmedia.github.io/Budget-Sandbox with the checklist below. The sandbox is served from `tellezmedia.github.io`, an origin the Worker already allows.

### 5. App to live (after approval)

1. Merge the `v3.6.0-beta` branch into `main` in the Budget repo.
2. Custom domain:
   - GoDaddy DNS: a CNAME record named `budget` pointing to `tellezmedia.github.io`.
   - GitHub > Budget > Settings > Pages: custom domain `budget.tellez.me` (the repo's `CNAME` file already has it), then check Enforce HTTPS once the certificate is ready.

### 6. Cleanup after deploy and test

Cloudflare > budget-plaid-worker > Settings > Variables and Secrets: delete `WORKER_API_KEY` and the stray `PLAID_EN`. v0.3.0 uses neither.

## Test checklist

1. Tony signs in: migration runs, PNC and Chime appear without relinking, the slot counter shows 2 of 10.
2. Sync now pulls transactions into Tony's queue only.
3. A second allowed account sees no banks, no queue, and its own empty Sheet.
4. An email not on `ALLOWED_USERS` is refused by the Worker. The app still works for Sheets-only use, and Bank sync shows "not enabled for this account".
5. Transfer pairs and round-ups collapse to single transfer lines.
6. Refund and payroll amounts post as deposits.
7. Setup wizard: complete, skip, go back, quit and resume.
8. School "No" path saves the school name and moves on; the "Yes" path creates Payouts rows.
9. Tips: log shifts, totals are correct, Deposit cash updates the balance and cash on hand, edit and delete recompute.
10. Grant deposit with spread: the balance gets the full amount, Budget income shows 1/N, and next month releases the next portion.
11. Zero-based budget: Left to assign reaches $0, and the month rollover carries assignments forward.
12. The admin Activity card shows both users. The daughter does not see it.
13. CORS: requests from any other origin fail.

## Worker API

Every route except OPTIONS needs `Authorization: Bearer <Google access token>`.

| Route | What it does |
|---|---|
| `GET /api/me` | `{ email, isAdmin }` |
| `GET /api/admin/activity` | Admin only. Each allowed user's last-seen time. |
| `GET /api/plaid/slots` | `{ used, limit: 10 }` |
| `POST /api/plaid/link-token` | Link token for a new bank |
| `POST /api/plaid/exchange` | Saves a new bank after Plaid Link. Uses a slot. |
| `GET /api/plaid/items` | The caller's banks, accounts, and sync status |
| `POST /api/plaid/items/:id/link-token` | Update-mode token for Reconnect (no new slot) |
| `GET /api/plaid/items/:id/balances` | Live balances (a paid Plaid call) |
| `POST /api/plaid/items/:id/map` | Stores an app account name on a Plaid account |
| `POST /api/plaid/items/:id/cutoff` | Changes the earliest date synced |
| `DELETE /api/plaid/items/:id` | Removes the caller's own bank at Plaid. Does not free a slot. |
| `POST /api/plaid/sync` | Syncs the caller's banks now |
| `GET /api/plaid/pending` | The caller's queue and mode |
| `POST /api/plaid/pending/resolve` | `{ ids }`: removes approved or rejected items and remembers them so they never come back |
| `GET/POST /api/plaid/mode` | `review` or `auto` |
