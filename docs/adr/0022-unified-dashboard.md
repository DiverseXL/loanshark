# ADR-0022: One shell, a Deal model, and discovery without server state

- Status: Accepted
- Date: 2026-11-30
- Step: 14

## Context

The owner reported three problems from screenshots. (a) There are two
layouts and two themes: the loan dashboard is a cream page with its own sidebar,
while Setup and Diagnostics render in the older navy top bar, and the
dashboard's Setup link jumps into that older layout. (b) The dashboard only
knows loans created in the current browser session or typed in by id, so a
wallet's existing loans never appear. (c) Nothing at the top level tells a
borrower or a lender what to do next.

The Step 14 audit (`docs/evidence/phase-14-audit.md`) confirms all three, and
records that there is no `eth_getLogs` call anywhere in the repository, no relay
outbox, no deployment block number in `deployment.json`, and no dashboard model.

## Decisions

### 1. One shell, one theme

`apps/web` renders one `AppShell` for every product route: Overview, Loans, one
loan, Requests, Setup, Diagnostics and Readiness. On wide screens the shell has
a persistent sidebar; below the breakpoint the sidebar becomes a menu opened by
a button. A single token set is shared with the landing page: navy `#090917`
and teal `#40e0d0` with the neutrals already defined in `app.css`. Setup,
Diagnostics and Readiness render inside the shell, so navigating from Overview
to Setup keeps the same layout. The legacy `.topbar` layout and the cream
`--dash-*` palette are removed rather than overridden. The landing page keeps
its own header and footer but uses the same tokens.

The sidebar links are Overview (`#/`), Loans (`#/loans`), Requests
(`#/requests`), Setup (`#/setup`), Diagnostics (`#/diagnostics`) and Readiness
(`#/readiness`). The wallet block at the bottom of the sidebar shows connection
state, the short account with copy, the native QOR balance, the allowlisted
token balances, the chain and identity guard chips, the seal account state and
Connect/Disconnect.

### 2. A Deal is a negotiation plus, when the commitment matches, an on-chain loan

A **Negotiation** is a request and offer record from the relay, identified by
`requestId`. A **Loan** is an on-chain loan, identified by `loanId`.

A negotiation links to a loan when the offer's terms, once opened, recompute to
an on-chain `loanId` under the deployment's chain id and settlement address
(the same `commitmentOf` that the contract uses). If the recomputed id is not
among the wallet's loans, or the offer cannot be opened, the negotiation stays
**unlinked**. It is a negotiation, not an on-chain loan, and the UI says so.
Discovery never guesses a link from amounts or counterparties.

### 3. Discovery without server state

The chain is the source for loans:

1. Read `eth_getLogs` for `LoanProposed` with the indexed `borrower` equal to
   the connected EVM address, and a second query with the indexed `lender`
   equal to it.
2. Start from the deployment block recorded in `deployment.json`. If it is
   absent, discovery returns `UNKNOWN` with an instruction to record it; it
   never scans from block zero.
3. Use the largest block range the RPC accepts, found by probing downward once
   per session and recorded in the evidence. The probe tries a configured
   maximum, halves the range on a range-too-large error, and keeps the largest
   accepted range.
4. For each loan id, read `stateOf`, `termsOf`, `repaidOf`, `outstandingOf` and
   `withdrawableOf` through the existing `readLoan`, and read the lifecycle
   events filtered by `loanId` with block timestamps for the timeline.

The relay is the source for negotiations: `GET /v1/inbox/:wallet` (received)
and the new `GET /v1/outbox/:wallet` (sent). Both are metadata only. The client
verifies an envelope before it displays its content.

### 4. No persistence

Deals are recomputed from the chain and the relay on every load. The existing
rule that browser storage is used only in the vault module stays: there is no
cache of loans or tokens in storage. Refresh is not persistence.

### 5. Refresh keeps honesty

Every 10 seconds, and on a manual button, the dashboard re-runs discovery. A
successful refresh updates the "last updated" time. A failed refresh keeps the
last good data on screen, visibly marked **stale**, with the failure reason; it
is never shown as fresh. Before the first successful load, the page says
"Reading the chain...".

### 6. Time is approximate

A countdown uses the latest block timestamp for "chain now" and the local clock
for the display tick, and is labelled approximate. When the block timestamp
cannot be read, the deadline is shown as a date with an `Unknown` countdown,
not a guessed one.

### 7. Money is per token

Amounts are formatted per token in human units with base units available in a
`title`. Amounts of different tokens are never summed; KPIs are grouped by
token. An unreadable amount is `Unknown`, not zero.

### 8. The privacy cost of reading the relay

Querying the inbox and outbox tells the relay the wallet address and the client
IP. This is recorded as a row in `docs/PRIVACY_FOOTPRINT.md` and in the typed
footprint data (`packages/privacy-footprint`). It is not hidden and not claimed
to be anonymous.

## Consequences

- The dashboard can show a wallet's loans on a fresh browser with no prior
  session state.
- Discovery costs one or two `eth_getLogs` calls plus per-loan reads per
  refresh; the block range probe is cached for the session only, in memory.
- An owner deployment must record a deployment block for discovery to start;
  until then the dashboard shows `UNKNOWN` with that instruction rather than an
  empty "no loans" claim.
- The cream theme and the legacy top bar are gone. Every product route shares
  one shell, and the tests assert that no route renders a second layout.

## Addendum: the entry bundle budget

Step 14 raises the entry-chunk budget in `scripts/check-web-bundle.mjs` from
600 KiB to 680 KiB. The dashboard pages are split into async chunks (Overview,
Requests and Readiness), but the shared dashboard model and the discovery layer
load with the app because the shell shows the attention count and the loan list
is seeded from discovery. The measured entry chunk and the per-chunk sizes are
recorded in `docs/evidence/phase-14-result.md`.

## Addendum: Step 14b presentation rules

Step 14b keeps every decision above and adds presentation-only rules:

- One token set (`--base`, `--surface`, `--line`, `--ink`, `--muted`,
  `--accent`, `--warn`, `--danger`, `--ok`) and one type scale (40/44 page
  title, 34/38 KPI value, 18/24 card title, 15/22 body, 13/18 small, 12/16 mono
  label). Small uppercase mono labels appear only in the breadcrumb and the KPI
  labels.
- One radius scale (cards 16px, controls 10px, pills 999px), the 4/8/12/16/24/
  32/48 spacing scale, a 240px sidebar and a 1180px content width. Borders only;
  no shadows, gradients, decorative icons or entrance motion.
- Instrument Serif 400 (latin woff2 only) is self-hosted for page titles and
  KPI values; Major Mono Display is used only for the wordmark; JetBrains Mono
  400 and 600 cover body text and labels. Those four faces are the complete
  set, and `scripts/check-web-bundle.mjs` asserts exactly four emitted woff2
  files, so adding a face fails the bundle check instead of shipping silently.
- The shell renders exactly one navigation landmark and one h1 per product
  route. `LoanArea` keeps the loan detail only; the Loans list is its own page.
- The CSS budget rises from 48 KiB to 60 KiB because the redesigned shell adds
  the sidebar, header, KPI, table and responsive rules. The measured CSS is
  54,989 bytes (recorded in `docs/evidence/phase-14b-result.md`).

## Addendum: Step 14c simplification

Step 14c keeps every decision above and narrows the shell:

- The sidebar has two primary items, Home (`#/overview`) and Loans
  (`#/loans`). Setup, Diagnostics, Readiness and Privacy details live in one
  collapsed `<details>` group at the bottom of the navigation with the note
  "For developers and reviewers."; it opens automatically while an advanced
  route is active.
- Requests is a tab of the Loans page, built from two links
  (`#/loans`, `#/requests`). The route stays deep-linkable and the tab adds no
  second `<nav>` landmark, so `#/requests` still renders inside the one shell.
- A disconnected wallet sees one connect card on Home and Loans, never KPI
  cards, empty-read wording or an account error for a wallet that is not there.
- The status pill has four exact tones: neutral, teal, amber and red, red only
  for a wrong account selected in QoreX.
- A failed read is one plain sentence, a Retry button and the raw reason inside
  a collapsed Technical details block. The internal `UNKNOWN` and `STALE`
  prefixes stay off the visible dashboard pages.
- A page may not widen the layout viewport. Wide tables scroll inside their own
  box; this is what keeps the sidebar and the footer in place at 390 px.
