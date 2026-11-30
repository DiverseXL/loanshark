# Step 14b owner checklist: the dashboard in a real browser

Status: BLANK, OWNER-SUPPLIED. An agent cannot fill this file. Run it with
QoreX on the Ethereum (coin 60) account, then repeat the mismatch check with
QoreX on Account 1 (the coin 118 account). Record what you see, including
anything that differs from the plan. Leave a field blank if you did not check
it; blank is evidence of a missing step, not of a pass.

Do not send any transaction for this checklist. It is a visual and layout
check only. Never paste a seed phrase or a private key anywhere.

## Before you start

- [ ] Built from the step's final commit and served with `pnpm --filter
      @loanshark/web preview` (or the hosted build).
- [ ] QoreX unlocked, on QoreChain Diana, Ethereum (coin 60) account active.
- [ ] Browser width about 1440 px for the first pass, then about 390 px.
- [ ] `deployment.json` still has `settlement: null`; note that the Overview
      therefore shows the not-deployed notice and UNKNOWN discovery.

## Each route at about 1440 px

For every row, record the answer in the last column. Expected: one sidebar,
one navigation landmark, one serif page title, the status pill at the top
right, the amber testnet notice under the title, four KPI cards on Overview,
the two cards side by side, and the stated empty states.

| Route | What to check | Result (OWNER-SUPPLIED) |
|---|---|---|
| `#/overview` | One sidebar and one title; breadcrumb `LOANS / OVERVIEW`; status pill `Live - Diana testnet` with a teal dot; four KPI cards: ACTIVE LOANS, YOU OWE, YOU HAVE LENT, WALLET; Needs your action and Get started side by side; Get started has exactly three numbered steps; Your loans and Recent activity below | |
| `#/loans` | One title; tabs All, Borrowing, Lending; filter with Needs action, Active, Closed; a search box for loan id or counterparty; the table scrolls inside its own container, not the page | |
| `#/requests` | One title; Received and Sent; the action button for each row reads Review the offer, Review the checks or Open the forms; New request opens the form in a right-hand panel | |
| `#/setup` | One title; no second "Setup" heading and no second testnet strip; the checklist items are links to the wallet, seal and records sections | |
| `#/diagnostics` | One title; the numbered technical panels; no second navigation | |
| `#/readiness` | One title; the deployment readiness table; no second navigation | |
| `#/loans/<id>` | Breadcrumb `LOANS / <short id>`; serif title `Loan with <counterparty>`; role badge "You are the borrower" or "You are the lender"; stepper; Your next action; two columns; timeline and transactions | |

## Each route at about 390 px

Expected: the sidebar is replaced by a top bar with a Menu button; one KPI
card per row; tables scroll inside their own container; no page-level
horizontal scroll.

| Route | Horizontal scroll? (yes/no) | One title? (yes/no) | Result (OWNER-SUPPLIED) |
|---|---|---|---|
| `#/overview` | | | |
| `#/loans` | | | |
| `#/requests` | | | |
| `#/setup` | | | |
| `#/diagnostics` | | | |
| `#/readiness` | | | |
| `#/loans/<id>` | | | |

## The identity mismatch state

The observed cause: QoreX had the coin-118 account active (native `qor1...`)
while the EVM account it reports belongs to the Ethereum coin-60 account.

- [ ] Switch QoreX to Account 1 (coin 118).
- [ ] Refresh the page and record the status pill text. Expected: `Switch
      account`.
- [ ] Record whether the banner under the title reads exactly: "QoreX has a
      different account active than the one it uses for transactions. Open
      QoreX, choose your Ethereum account, then refresh."
- [ ] Record whether the wallet block explains the mismatch on hover (the
      identity chip title).
- [ ] Switch back to the Ethereum account and record whether the pill returns
      to `Live - Diana testnet`.

Result (OWNER-SUPPLIED):

## What the screenshots cannot show

`docs/evidence/phase-14b-screens/` was captured by headless Chrome in the
disconnected state only. It shows no wallet, no chain data and no live status
pill, and the 390 px captures use a device scale factor because Chrome clamps a
headless window to about 500 px. Compare them with what you see; do not treat
them as proof of the connected state.
