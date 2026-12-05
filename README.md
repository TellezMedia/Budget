# Budget

A personal budgeting app in a single HTML file. Each person signs in with Google and gets their own Google Sheet ("Budget App Data") in their own Drive. Bank sync runs through a small Cloudflare Worker that talks to Plaid.

- **App:** `index.html`, hosted on GitHub Pages at https://budget.tellez.me (also https://tellezmedia.github.io/Budget)
- **Bank sync Worker:** `worker/index.js` (`budget-plaid-worker`), Cloudflare Workers + KV
- **Current version:** app v3.8.0-beta, Worker v0.3.0

## What it does

- **Safe to spend:** three cards at the top of Budget (In your account, Safe to spend, Lowest point) built from a day-by-day look at your balance over the next 30, 60, or 90 days.
- **Cash Flow:** a chart and day list of your balance at the end of each day, a "What if I spend this today?" slider, and a check before saving anything that would leave you short, with a fix-it card for bills due just before payday.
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
- **Guided tour:** a first-time tour after setup, a one-time "what's new" tour after updates, and a Safe to spend explainer on the ? button. Replay from Settings > Tour.

## Where data lives

| What | Where |
|---|---|
| Budget data | The signed-in user's own Google Sheet. Nobody else can see it. |
| Plaid access tokens, sync cursors, review queue | Cloudflare KV, filed under each user's Google ID (`u:<sub>:...`). |
| Who may use bank sync | The `ALLOWED_USERS` Worker variable. The first email is the admin. |

The page itself holds no secrets. Every Worker call sends the user's Google access token, and the Worker checks it with Google before doing anything.

### Sheet tabs

Existing tabs keep their columns in the same order. New columns only go at the end, and existing tabs pick them up on next sign-in:

- v3.6.0: `Source` at the end of Register.
- v3.7.0: `CountInCashFlow` on Accounts; `Phone`, `AcctLast4`, `NameOnAccount` on Recurring; `Day1`, `Day2` on DirectDeposits.

`AcctLast4` holds exactly 4 digits. The app never stores full account numbers, passwords, PINs, SSNs, or security answers.

v3.6.0 added these tabs (created automatically on next sign-in):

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

Meta keys: SetupDate, FirstName, SetupProgress, SchoolName, EarnsTips, TipEmployer, DefaultTipOut, CountCashOnHand, BudgetStyle, PlaidMode, Cushion, CashFlowWindow, TourVersion.

## Tour targets

The tour finds elements by `data-tour`. Missing or hidden targets are skipped.

| data-tour | Element |
|---|---|
| `in-account` | "In your account" card on Budget |
| `safe-to-spend` | "Safe to spend" card on Budget (holds the ? button) |
| `lowest-point` | "Lowest point" card on Budget |
| `left-to-assign` | "Left to assign" card (zero-based budget only) |
| `nav-cashflow` | Cash Flow nav tab |
| `nav-bills` | Bill Tracking nav tab |
| `nav-register` | Register nav tab |
| `nav-tips` | Tips nav tab (shown only with tips on) |
| `nav-settings` | Settings nav tab |
| `cashflow-chart` | Chart box on Cash Flow |
| `spend-slider` | Row holding the "What if I spend this today?" slider and number box |
| `bank-sync` | Bank sync card in Settings |

## Due-date help links

The fix-it card can link a bill to the company's own help page about changing a due date. The list (`DUE_DATE_HELP` in `index.html`) only holds pages that were opened and confirmed on the company's own site, and never phone numbers. None could be opened during the v3.7.0 build, so it is empty and every bill shows "Find the number on your bill or in the company's app."

Candidates found by search but not opened. Check each one in a browser before adding it:

| Company | Page |
|---|---|
| Verizon | verizon.com/support/pay-bill-faqs/ |
| Chase | chase.com/personal/credit-cards/education/basics/how-to-change-your-credit-card-payment-due-date |
| American Express | americanexpress.com/us/customer-service/faq.change-payment-due-date.html |
| Credit One | creditonebank.com/faqs/settings/change-payment-due-date |
| Discover | discover.com/account-management-tips/ |
| Capital One | capitalone.com/help-center/credit-cards/payments-credit-card-support/ |
| Duke Energy | duke-energy.com/home/billing/pick-your-due-date |
| AES Indiana | aesindiana.com/custom-due-date |
| Citizens Energy | info.citizensenergygroup.com/payment-faqs |

No clear page turned up for AT&T, Citi, or T-Mobile. To add one, put an entry like `{ match: /verizon/i, name: 'Verizon', url: 'https://www.verizon.com/...' }` in the list.

## Plaid limits

The app is on Plaid's free Trial plan in Production:

- **10 bank connections (Items) total, ever.** Removing a bank does not give its slot back. Settings shows "Bank connections used: X of 10". The app asks before every new connection and warns harder when fewer than 3 are left.
- **Reconnect does not use a slot.** When a bank needs you to log in again, Reconnect uses Plaid's update mode, which reuses the existing connection.
- **Live balances are a separate, per-call Plaid product.** The app only asks for them when you choose "Set the app balance from the bank" or "Use bank balance". It never checks in the background.

## Deploy

### v3.8.0-beta

App only. Nothing changes in Cloudflare, Plaid, or Google Cloud.

1. `main` now holds v3.8.0-beta. GitHub Pages republishes https://budget.tellez.me within a minute or two.
2. Hard refresh the page (or close and reopen it on a phone) so the new version loads.
3. Sign in. The what's new tour starts once on the Budget screen.

The tour lives in its own `<script>` block in `index.html` (from `tour.js` in the v3.8.0 tour kit). Copy changes go in its `STEPS` object.

### v3.7.0-beta

App only. Same steps: merge to `main`, then sign in once so the new Sheet columns are added.

The Cash Flow chart loads Chart.js from cdnjs. If that is blocked, the tab still shows the cards, slider, and day list, with a note in place of the chart.

### First-time setup (v3.6.0, already done)

#### 1. Worker

Either:

- Cloudflare dashboard > Workers & Pages > budget-plaid-worker > Edit code. Replace everything with `worker/index.js`, then Deploy.
- Or from the `worker/` folder: put the PLAID_ITEMS namespace ID in `wrangler.toml`, then run:

```bash
wrangler deploy
```

`keep_vars = true` in `wrangler.toml` keeps the variables set in the dashboard.

#### 2. Worker variable

Cloudflare > budget-plaid-worker > Settings > Variables and Secrets > Add:

- Type: Text
- Name: `ALLOWED_USERS`
- Value: Tony's Gmail, then his daughter's Gmail, comma-separated. Tony's goes first, because the first email is the admin.

These should already exist and stay as they are: `PLAID_CLIENT_ID` (secret), `PLAID_SECRET` (secret), `PLAID_ENV` = `production`, the `PLAID_ITEMS` KV binding, and the cron trigger `0 8 * * *`.

#### 3. Google Cloud Console

APIs & Services for OAuth client `803010094338-5deiv8s131d8m5qjr12pqt6kcod01msp`:

1. If the OAuth consent screen is in Testing, add the daughter's Gmail under Audience > Test users.
2. Under Data Access (scopes), confirm `.../auth/userinfo.email` is listed. Add it if not.
3. Under Clients > the web client > Authorized JavaScript origins, confirm both `https://budget.tellez.me` and `https://tellezmedia.github.io` are there.

#### 4. Custom domain

- GoDaddy DNS: a CNAME record named `budget` pointing to `tellezmedia.github.io`.
- GitHub > Budget > Settings > Pages: custom domain `budget.tellez.me` (the repo's `CNAME` file already has it), then check Enforce HTTPS once the certificate is ready.

#### 5. Cleanup

Cloudflare > budget-plaid-worker > Settings > Variables and Secrets: delete `WORKER_API_KEY` and the stray `PLAID_EN` if they are still there. v0.3.0 uses neither.

## Test checklist

### v3.8.0 (Type and tour)

1. Header shows BUDGET at 32px ExtraBold with the version badge; 24px on a phone.
2. Sign-in screen uses the new brand treatment.
3. Big numbers are ExtraBold; forms and tables are unchanged.
4. New user: finishing setup starts the first-time tour; finishing or skipping saves TourVersion and it never auto-starts again.
5. Existing user: the what's new tour starts once after update, then never again.
6. The ? on Safe to spend starts the 5-step explainer anytime.
7. Settings > Take the tour replays the first-time tour.
8. Tips step only appears with EarnsTips on; Left to assign step only with zero-based budget.
9. The Try it step: moving the slider shows the green confirmation and the Next button glows; the chart stays visible.
10. Phone: the tour card sits at the bottom of the screen and never covers the highlighted item.
11. Escape skips, arrow keys move between steps.
12. No console errors.

### v3.7.0 (Cash Flow)

1. Biweekly paydays land on the right dates across month boundaries; weekend paydays move to Friday.
2. Twice a month uses Day1 and Day2.
3. A bill due on the 31st falls on Feb 28 (or 29).
4. Paid recurring charges and matched Register entries do not double count.
5. An unpaid past-due bill shows as due today.
6. Safe to spend equals lowest point minus cushion, floor $0.
7. The slider updates the cards, chart, and message live and never saves.
8. Tapping a chart day on a phone shows that day's breakdown.
9. A one-time expense that dips once shows the one-time message with the right dates.
10. A recurring bill due 2 days before payday each month shows a timing problem, and the fix-it card suggests days that really clear it.
11. A recurring bill larger than the monthly surplus shows a money problem with the right monthly gap.
12. Lowering a paycheck triggers the check.
13. Save anyway leaves a home banner that clears once fixed.
14. AcctLast4 rejects anything but 4 digits.
15. Help links open only confirmed official pages; unknown companies show the fallback text.
16. Works for a user with no Plaid connection and no tips.

### v3.6.0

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
