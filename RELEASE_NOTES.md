# Budget app, release notes

## v3.8.0-beta, bolder type and a guided tour

App only. No Worker changes; budget-plaid-worker stays at v0.3.0.

### Bolder type

- The header now reads **BUDGET** in JetBrains Mono ExtraBold at 32px, with a
  green `v3.8.0 BETA` badge beside it. The header is 64px tall. On a phone the
  brand is 24px and the badge 12px.
- The sign-in screen uses the same brand and badge, larger (40px), centered
  above the title. The title is JetBrains Mono ExtraBold too.
- Big numbers are ExtraBold: every card value (now 26px), including In your
  account, Safe to spend, Lowest point, and Left to assign, plus the balances on
  the account chips. Body text, forms, tables, and lists are unchanged.

### Guided tour

Three short tours that point at the real parts of the app:

- **First-time tour** (up to 15 steps): starts right after you finish the setup
  wizard. Replay it anytime from Settings > Tour > Take the tour.
- **What's new** (9 steps): shows once to people who already finished setup,
  the first time they open v3.8.0. Finish or skip it and it doesn't come back.
- **Safe to spend explainer** (5 steps): the new **?** in the corner of the Safe
  to spend card.

The Tips step only shows if you log tips, and the Left to assign step only with
a zero-based budget. On a phone the tour card sits at the bottom of the screen.
Escape skips; the arrow keys move back and forward. A tour never starts while a
popup is open, and never on its own in sample-data mode.

The "Try it" step lets you move the spending slider on Cash Flow. You see a
green confirmation and the Next button lights up.

To keep the highlighted item clear of the phone's tour card, the Cash Flow
chart is a little shorter on phones (220px instead of 300px).

### Sheet changes

- Meta key: `TourVersion` (set to `3.8.0` when a first-time or what's new tour is
  finished or skipped).

## v3.7.0-beta, cash flow and safe to spend

App only. No Worker changes; budget-plaid-worker stays at v0.3.0.

The idea behind this release: the money in your account today is not all yours
to spend, because some of it is already needed later. A budget can balance for
the month and still leave you short on a specific day. This release shows you
which day, and by how much.

### Three new cards at the top of Budget

- **In your account:** your counted accounts, plus cash on hand from tips if that
  setting is on.
- **Safe to spend:** your lowest balance over the next 30 days (or 60 or 90),
  minus the cushion you set. Never below $0.
- **Lowest point:** that lowest balance, with the date and the bill behind it
  ("Jan 4, after car insurance").

One plain sentence sits under the cards. When a problem shows up in the next
180 days, a banner appears under it until it's fixed.

### New Cash Flow tab

Between Budget and Bill Tracking:

- **Chart** of your balance at the end of each day. A dashed line marks $0, and
  a faint one marks your cushion. Below $0 the line turns red and dashed. Dots
  mark paydays, bills, and payouts. Hover (or tap on a phone) to see what
  happens that day.
- **Window and account:** 30, 60, or 90 days, and all accounts or one account.
- **"What if I spend this today?"** A slider ($0 to $500) and a number box. The
  chart, cards, and a short message update as you move it. It never saves.
- **Day list:** what comes in, what goes out, and the end-of-day balance. Short
  days are marked with a warning icon and red text.

### What goes into the numbers

- Paydays from Direct Deposits: weekly, every two weeks, monthly, and a new
  "Twice a month" with two pay days you choose (1st and 15th if left blank).
  A payday on a weekend moves to the Friday before.
- School payouts you're still waiting on, on their expected date.
- Recurring charges by frequency. A charge due on the 31st lands on the last day
  of shorter months. Annual charges have no month in the app, so they are left
  out.
- Debt minimums on their due day, unless you already scheduled a payment for
  that debt that month. Scheduled payments on their date.
- Everyday spending: categories with a planned amount that no recurring charge
  uses, spread evenly across each day.
- Anything already in your Register (amount within 10%, within 3 days, similar
  name) or marked paid is not counted twice. A bill whose date passed with no
  match shows as due today, "(not paid yet)".
- Logged tips count through cash on hand. Future tips are never guessed.

### Heads up before you save

Adding or changing a recurring charge, adding an expense dated today or later,
scheduling a debt payment, or lowering or deleting a paycheck now checks the
next 90 days (one-time items) or 180 days (everything else). If it leaves you
short where you weren't before, a popup explains which kind of problem it is,
with a before-and-after chart:

- **Short for a bit:** how much, and the dates. Suggests the first date it fits.
- **Due before payday:** short around the same days every month. Shows a fix-it
  card.
- **Income doesn't cover it:** how far behind you'd be each month, and roughly
  how much you'd need to cut.

Change date, Save anyway, or Cancel. If you save anyway, the warning stays on the
home banner until the numbers no longer show the problem.

### Fix-it card

For a bill that's due just before payday:

- The two best due days to ask for, tested against the next 180 days, picking
  days just after a payday first.
- Your saved phone number for that company as a tap-to-call link.
- A short script to read, with a Copy button, and two tips.
- **Done, it's changed** asks which day you got and updates the bill.

Bill Tracking has a new "Contact info (optional)" section: phone, the last 4
digits of the account (exactly 4 digits, never the full number), and the name
on the account. There are no fields for passwords, PINs, SSNs, or security
answers.

The built-in list of company help pages is empty in this release. None of the
candidate pages could be opened and confirmed during the build, so every bill
shows "Find the number on your bill or in the company's app." See the README for
the candidates to check.

### Settings

A new "Safe to spend" section: cushion (default $0), window (30, 60, or 90
days), and a switch per account for whether it counts (default on).

### Sheet changes

Columns added at the end only. Existing tabs pick them up on next sign-in.

- Accounts: `CountInCashFlow`
- Recurring: `Phone`, `AcctLast4`, `NameOnAccount`
- DirectDeposits: `Day1`, `Day2`
- Meta keys: `Cushion`, `CashFlowWindow`

## v3.6.0-beta, bank sync, guided setup, tips, school aid, zero-based budgets

Ships with budget-plaid-worker v0.3.0. The two go out together: v3.6.0 needs
the new Worker, and the new Worker no longer accepts the old API key.

### Accounts and security

The app now asks for your email address at sign-in (one new consent screen for
everyone). Settings shows which Google account you are signed in with. There is
no API key in the page anymore. Every bank sync call sends your Google sign-in,
and the Worker checks it with Google and against its allow list. Each person's
banks, queue, and settings are filed under their own Google ID, so nobody sees
anyone else's bank data.

### Bank sync is live

Settings > Bank sync replaces the "Coming soon" card:

- **Connecting a bank.** Connect with Plaid, then match each bank account to an
  app account, create a new one, or ignore it. You can set the app balance from
  the bank's current balance while you are there, or later with "Use bank
  balance". Live balances cost a Plaid call each, so they only happen when you ask.
- **Bringing transactions in.** Sync now, plus the nightly 3 AM sync. Choose to
  review each transaction or add them automatically. Auto mode applies them when
  you open the app, since the Worker can't write to your Sheet overnight.
- **Review queue.** Approve, reject, change the category, or change the account,
  one at a time or in bulk. The count shows on the Settings tab.
- **Money in and money out.** Negative Plaid amounts (refunds, payroll, interest)
  post as deposits.
- **Transfers and round-ups.**
  - Transfers between two of your own linked accounts become one transfer line
    instead of an expense plus a deposit.
  - Chime round-ups are grouped into one transfer per day.
- **Duplicates and bills.**
  - A bank transaction that matches something you typed in by hand (same account,
    same amount, within 3 days) is flagged as a possible duplicate instead of
    being added.
  - A bank charge that looks like one of your recurring bills (similar name,
    amount within 10%) marks that bill paid for the month.
- **Categories.** Plaid's categories map to yours (fast food and restaurants to
  Dining Out, groceries to Groceries, gas to Gas, and so on). Change a category
  in the queue and the app remembers that merchant from then on.
- **Bank status and slots.**
  - Each bank shows its last sync and any error. If the bank needs you to log in
    again, Reconnect fixes it without using a new connection.
  - "Bank connections used: X of 10" is always visible. Connecting a bank asks
    first every time, with a stronger warning when fewer than 3 are left.
  - Removing a bank asks first and says plainly that the slot is not refunded.
- **Signed in but not on the allow list?** Everything else still works with your
  Sheet. Bank sync just says it is not enabled for your account.

### Guided setup

The two-step setup modal is gone. New users get an 11-step wizard:

1. Welcome
2. Income
3. Tips
4. School
5. Bank accounts
6. Bills
7. Debts
8. Everyday spending
9. Savings
10. Budget style
11. Your plan

It has a progress bar, Back and Skip on every step, and a one-line reason for
each step. Progress is saved to the Meta tab, so "Finish later" picks up where
you left off at your next sign-in. The last step adds everything up and says
plainly whether you are short or have money left to assign. Settings > Run setup
again reopens it.

### Tips tab

Turned on by "I earn tips" (setup or Settings).

- **Logging shifts.** Log date, shift, hours, cash, card, tip-out (dollars or
  percent of sales), and sales. Card tips are tracked only, since they arrive on
  the paycheck.
- **Cash on hand.** Cash tips minus cash deposited. Deposit cash logs a Register
  deposit and raises that account's balance. Cash on hand counts as available
  money on the Budget screen unless you switch that off in Settings.
- **Totals and stats.**
  - Running totals for this week, this month, year to date, and all time.
  - Stats for net tips, effective hourly rate, average per shift, best day, and
    best shift.

### School aid

Register deposits now have a Source: Paycheck, Grant, Loan, or Other. A grant or
loan can be spread across the semester (4 months by default). The full amount
goes into the account, but only one share a month counts as income. A grant or
loan deposit also checks off the closest expected payout from setup or
Settings > School.

### Zero-based budgeting

New per-person budget style. "Left to assign" is this month's income (deposits,
released school aid, and cash tips if counted) minus what you've assigned to
categories and goals. Category cards show Assigned, Spent, and Remaining. A new
month starts with last month's assignments. Plan vs. actual stays exactly as it
was and is still the default for existing users.

### Savings goals

Goals (name, target, monthly amount) show on the Budget screen in both styles,
with "Add money" to record what you've put away.

### Sheet changes

- **New tabs:** Tips, CashDeposits, Payouts, Allotments, Goals, BudgetMonths,
  MerchantRules, and PlaidMap. They are created automatically on next sign-in.
- **Register:** gains a Source column at the end. Nothing existing moved.

### Quieter fixes

- Sheet writes now go out one at a time in order. Before, two quick writes could
  land in the Sheet out of order, and a later edit or delete could hit the wrong row.
- Default categories are written to the Sheet in a single call.

### Known gaps

- If a transfer's other half is at a bank that isn't linked, it stays an expense
  or deposit. In auto mode, an unmatched transfer waits 3 days for its other half
  before it's added.
- Round-ups with only one side linked adjust only that account.
- Deposits that come in through bank sync are recorded with Source "Bank sync".
  To spread a grant across the semester, log it by hand. The bank copy will then
  show up as a possible duplicate, and you can reject it.
- Renaming a category in setup updates recurring bills but not past Register entries.

## v3.5.0-beta, category colors are now real and user-picked

Category colors used to be purely positional, whatever color lined up with a
category's place in the list. Add, delete, or reload, and colors could shift for
categories you never touched. Accounts already had real, stored colors, Categories
never got the same treatment until now.

**Add category is now a modal** with a name field, planned amount, and a native color
picker, opened from an "Add category" button on both Budget and Bill Tracking, so you
can create a category from wherever you happen to need one without switching screens.
The color you pick is stored in the Categories tab and stays attached to that category
regardless of order or how many others get added later.

Categories loaded from a sheet saved before this change (no color in column C) get a
cycling fallback color assigned on read, same as before, so nothing breaks, they just
won't have a deliberately chosen color until you edit them.

### Known gap

There's no way yet to change a category's color after creating it, short of deleting
and re-adding it. Worth a follow-up if that comes up.

## v3.4.0-beta, category card grid replaces pie chart and progress bars

The pie chart and the progress bar list were both answering "how's my spending by
category" in overlapping ways, made worse once default categories seeded in at zero.
Replaced both with a single 4-wide grid of square cards, one per category.

Each card gets a full background wash in that category's color, a percent-to-budget
badge in the top-right corner, and the budgeted versus actual amounts. A category with
no budget shows -- in the badge instead of a percent, since there's nothing to measure
against yet.

Categories with no budget and no spending stay hidden from the grid entirely, so
seeding twelve default categories doesn't mean seeing twelve empty cards, only ones
you've actually engaged with show up.

Canvas-based pie drawing is gone along with the color legend it needed, categories are
distinguished by their card's own wash now instead of a separate key.

## v3.3.2-beta, default categories restored

v2.5.2 had a fixed set of budget categories (Food, Gas, Groceries, Entertainment,
Shopping, Health, Utilities, Subscriptions, Dining Out, Personal Care, Auto, Other).
That list didn't carry over when Budget was rebuilt for this shell, categories became
fully free-form with nothing pre-filled, which meant a fresh sign-in started with an
empty dropdown everywhere a category is picked. That was a regression, not an
intended change.

Fixed: the same default list now seeds automatically the first time you set up, and
also retroactively for any account that's already signed in with zero categories, so
existing users pick it up on their next load too. Since categories here are editable
entries rather than a locked list, you can still rename, delete, or add more on top,
"Other" is just one of the defaults now rather than a special fallback.

## v3.3.1-beta, nav styling tweak

Nav text is larger, "Bill Tracking" is back to one line instead of stacked, and thin
vertical dividers now separate each nav item. No functional changes.

## v3.3.0-beta, Bill Tracking, running debt balances, history, recurring dismiss

**Bill Tracking replaces the separate Recurring Charges and Debts tabs.** One screen,
two sections. Recurring charges keep their own form and table at the top, debts sit
below. The standalone Debts nav item is gone.

**Recurring charges now have a real paid status.** "Mark paid" opens a small modal
asking which account it came from, deducts that account's balance, logs it to
Register, and flips the badge to Paid for the current cycle. It resets to Due
automatically once the next cycle starts, based on the charge's own paid month rather
than a manual reset.

**Debts get a running balance.** "Log a payment" asks for an amount and an account,
then reduces the debt balance, deducts the account balance, and logs it to Register,
same mechanism as recurring charges. "Schedule a payment" does the same for a future
date. Scheduled payments sit in a visible list and apply themselves automatically once
their date arrives, no confirmation step, checked every time the app loads or you
navigate.

**Low balance alert field is gone.** Removed from the Settings form, the account
table, and the Sheet write. The Accounts tab header dropped from four columns to
three, existing sheets with a leftover Threshold column are unaffected, the app just
stops reading and writing it.

**History lives in the Sheet.** A new History tab captures each closed month's income,
spend, surplus, and category breakdown. This only starts from your setup date, nothing
before it gets backfilled, which is also the boundary Plaid will respect once that's
connected, so bank sync and history never disagree about where the timeline starts. A
compact history list now shows on the Budget screen under Upcoming charges.

**Recurring detection can be dismissed.** A "Not recurring" option next to the "Looks
recurring" badge in Register. Dismissing it adds the description to an ignore list
that persists in the Sheet, so the same false positive won't keep coming back.

### A few things worth knowing

History's income figure for a closed month falls back to your current direct deposit
schedule if no deposit transactions were logged that month, since payroll generally
isn't itemized as a transaction in this app. That's an approximation, worth watching
once you have a few real months to compare against.

Recurring charges and debt payments now both write directly to Register when marked
paid or logged, so Register is becoming the single source of truth for what actually
happened, separate from what's planned.

### Suggested commit message

`Merge recurring charges and debts into Bill Tracking as v3.3.0-beta: real paid
status and account deduction for both, auto-applying scheduled debt payments, sheet-
backed month history from setup date, dismissible recurring detection, low balance
field removed`

## v3.2.0-beta, account balances on Budget, Google Sheets sync

**Account balances on the Budget screen.** A new top row shows each account as a color
coded chip, same style as the Register chips, with a combined total balance shown
underneath. This is read only here, editing still happens in Settings or by logging a
transaction in Register.

**Google Sheets sync.** "Continue with Google" now does a real sign-in and connects to
your existing "Budget App Data" Sheet from v2.5.2, reusing the same Client ID. Your old
tabs (Expenses, Bills, Scheduled, Balances, Transactions) are never read or written to.
Six new tabs hold this app's data: Accounts, Categories, Recurring, Register, Debts,
DirectDeposits. As agreed, nothing from the old tabs is migrated automatically, a fresh
Google sign-in starts empty and opens the setup modal, same as before, except now what
you add actually persists.

Every add, edit, and delete across Budget, Recurring Charges, Register, Debts, and
Settings writes through to the matching tab. Failed writes (offline, expired session)
queue locally and retry automatically the next time the app successfully talks to your
Sheet. Editing an account's balance from a Register transaction updates that account's
row in the Accounts tab too, so balances stay consistent everywhere.

"Try it with sample data" is unchanged, still a local demo that never touches your
Sheet.

"Reset all data" now branches by mode. In sample mode it resets to the sample set like
before. In Google mode, it's a real destructive action against your actual Sheet, so it
requires typing RESET before it clears the six new tabs. Your old v2.5.2 tabs are never
touched by this either.

A new "Open my Sheet" item in the header menu opens your connected Sheet directly, only
visible once you're signed in with Google.

### Known gaps

Color conflict checking (two accounts sharing a color) from v2.5.2 wasn't carried over
yet. Token refresh and offline retry logic is ported from v2.5.2 but hasn't been tested
against a real expired session in this rebuild, worth verifying once you're using it
for real. No calendar view, as noted in the previous release.

### Suggested commit messages

`Redesign app shell as v3.0.0-beta: budget-first nav, recurring detection in
register, debts tracking, first-login setup modal (sample data, no backend yet)`

`Add direct deposit section to settings as v3.1.0-beta: recurring payroll now drives
the budget income calculation instead of manual deposits`

`Add account balances to budget home and reconnect Google Sheets sync as v3.2.0-beta:
reuses the v2.5.2 sheet and client ID with six new tabs for the redesigned data model`

## v3.1.0-beta, direct deposit

Added a Direct deposit section to Settings, under Accounts. This is where regular
payroll lives now: name, amount, paying account, frequency (Weekly, Biweekly, Twice a
month, Monthly), and a next pay date field for cycles that aren't tied to a calendar
day, like every fourteen days.

Budget's Income this month now calculates from these entries instead of summing manual
deposit transactions. A biweekly $2,350 paycheck normalizes to roughly $5,096 a month,
the same normalization approach Recurring Charges already used for weekly and annual
items.

Manual deposits in Register are unchanged, they still log to transaction history and
adjust account balances, they just no longer drive the Income number. That's meant for
one-off money in, like a bonus or a reimbursement, without it inflating your monthly
surplus.

No changes to the Register transaction type dropdown or its plus and minus sign
display, confirmed that's already working as expected.

## v3.0.0-beta, phase 1 shell redesign

This is a frontend-only redesign of the app shell. It runs entirely on sample data or on
an empty, freshly set-up account. It does not yet talk to Google Sheets, Google OAuth,
or the Plaid Cloudflare Worker. That reconnection is phase 2.

### What changed

Navigation is now Budget, Recurring Charges, Register, Debts, Settings. Budget is the
default screen instead of Dashboard.

**Budget** is the new home screen. It shows income, recurring charges, and surplus for
the current month, a spending by category pie chart with the legend on the left, an
inline category manager where you can add a category and a planned monthly amount
without leaving the screen, progress bars for each category against its plan, and a
short upcoming charges list.

**Recurring Charges** replaces Bills. Same fields (amount, due day, account,
frequency), plus an optional category so it rolls into the Budget breakdown. The old
Scheduled screen was folded in here conceptually, a recurring charge with any
frequency covers what Scheduled used to handle for repeating items.

**Register** replaces Transactions and folds in the old Expenses screen. Accounts are
listed at the top, color coded, same as the old Dashboard's account cards. Manual entry
supports expenses, deposits, and transfers in one form. Any expense description that
repeats gets a "Looks recurring" badge, with a button that jumps to Recurring Charges
with the details pre-filled.

**Debts** is new. Tracks credit cards and loans individually: balance, minimum due,
credit limit, utilization, due day, and a free text status field. Kept separate from
Recurring Charges since paying down a balance isn't a monthly expense in the same
sense.

**Settings** replaces Accounts. Same account management as before (add, edit, color,
low balance alert), plus a Bank sync section with Plaid stubbed in as disabled and
labeled "Coming soon," and a Google account section showing sample data or
not-connected status.

**Setup modal** appears on first login (simulated here by "Continue with Google," which
starts from a blank slate). Step one adds accounts with colors. Step two shows the
Plaid connect stub, disabled, skippable. Finishing the modal drops you into the app on
the Budget screen. "Try it with sample data" skips the modal entirely and loads a
representative data set instead, since it's meant as a demo shortcut rather than a
real first login.

### Known gaps, expected for phase 1

No Google Sheets read or write. No Google OAuth. No Plaid connection, sync, or
webhook handling. No calendar view (the old Dashboard calendar was dropped from this
pass, let me know if you want it back as a secondary Budget view). Data resets to the
sample set on reload since nothing persists yet.

### Next up, phase 2 candidates

Reconnect Google Sheets read and write for every screen. Reconnect Google OAuth.
Reconnect the Plaid Worker for PNC and Chime, using the same recurring detection path
that manual entries use in Register. Decide whether the day by day cash flow calendar
comes back as a secondary Budget view.

### Suggested commit message

`Redesign app shell as v3.0.0-beta: budget-first nav, recurring detection in
register, debts tracking, first-login setup modal (sample data, no backend yet)`
