# Step 14 audit: routes, layouts, themes and what already exists

Recorded 2026-11-29. Task 0 of Step 14. **No code changed in this task**; this
file is the audit the rest of the step depends on.

Start commit: `6cb401d` on `main` (the Step 12b docs commit).

`git status --porcelain` before the audit:

```
 M docs/evidence/phase-06-owner-deploy.json
 M docs/evidence/phase-06-owner-deploy.md
?? .agents/
?? skills-lock.json
```

The first two are the owner's deployment evidence and were not altered. The
last two are untracked local tooling (the design skill and its lockfile) and
were also not altered.

Baseline suites at the start commit, run before any change:

| Suite | Result |
|---|---|
| `pnpm test` (vitest) | **436 passed, 1 skipped** in 50 files |
| `pnpm test` (Hardhat, in-process network) | **66 passing** |

## Which steps exist

Steps 11, 12 and 12b are in the history. **There is no Step 13** in this
repository: no phase-13 evidence file of any name, no commit naming it, and no
readiness page or run guide in `apps/web`. The "readiness" text that exists is
Step 6b prose (`docs/evidence/phase-06-result.md`, README) and is not a screen.
`docs/evidence/phase-12b-result.md` is the latest step result.

Relevant evidence files: `phase-11-result.md` (loan controller and dashboard
shell), `phase-11-owner-run.md` (blank owner checklist), `phase-12-result.md`
and `phase-12b-result.md` (landing and privacy summary), `phase-10-result.md`
(negotiation flow).

## Routes

`apps/web/src/router.ts` parses the hash into six routes. `ROUTES` (the top-bar
list) names four of them.

| Hash | Component | Layout and theme | Tests |
|---|---|---|---|
| `#/` | `landing/Landing.tsx` (lazy) | Landing shell, navy and teal since Step 12b; top bar and global footer hidden | `landing.test.tsx`, `landing-static.test.ts`, `landing-theme.test.ts` |
| `#/privacy` | `landing/PrivacyPage.tsx` (lazy) | Product navy shell, top bar hidden | `privacy-page.test.tsx` |
| `#/setup` | `negotiation/SetupArea.tsx` | Legacy navy top bar (`.page`, `.topbar`) | `negotiation-screens.test.tsx` |
| `#/loans` | `loans/LoanArea.tsx` (lazy) | Cream dashboard shell (`.dash`, `.dash-sidebar`); top bar and footer hidden | `loan-area.test.tsx` |
| `#/loans/:id` | `loans/LoanArea.tsx` | Same cream dashboard shell | `loan-area.test.tsx` |
| `#/diagnostics` | panels inside `App.tsx` | Legacy navy top bar | `hygiene.test.ts`, panel tests |

There is no `#/requests`, no `#/readiness`, no Overview route of its own (the
Overview is the top of `#/loans`) and no shell-owned route list.

## The two layouts, confirmed

**(1) Legacy top bar.** `apps/web/src/App.tsx` renders
`<div className="app-shell" data-route=...>` with a `.testnet-banner`, a
`.page` wrapper and a `.topbar` containing the wordmark, the testnet badge, the
account and chain summary, the identity badge and `ROUTES.map(...)` links
(Home, Privacy, Setup, Loans, Diagnostics). Setup and Diagnostics render inside
this shell. The theme is `--navy #090917` and `--teal #40e0d0` from
`apps/web/src/app.css`.

**(2) Cream dashboard.** `apps/web/src/loans/LoanArea.tsx` renders its own
`<div className="dash">` with `<aside className="dash-sidebar">`. The sidebar
links are Overview, Your loans (both `#/loans`), then `href="#/setup"` and
`href="#/diagnostics"`. Those two links leave the cream shell and render the
legacy top bar, which is exactly the jump the owner reported. The palette is
`.app-shell:is([data-route="loans"], [data-route="loan"])` with `--dash-*`
variables: `#f7f6f3` background, `#fbfaf7` surfaces, `#171a10` text, olive
`#58661f` accents. That is a second theme.

There is no single shell component. Navigation is duplicated: four links in the
top bar, four in the dashboard rail, and nine in-page anchors in the overview.

## The reported problems, verified

**(a) Two layouts and two themes.** Confirmed as above. The dashboard's Setup
and Diagnostics links are full page loads into the legacy shell.

**(b) The dashboard only knows this session's loans.** Confirmed.
`apps/web/src/loans/book.ts` is an in-memory list; `App.tsx` holds it in React
state (`const [book, setBook] = useState<BookLoan[]>([])`). A loan enters it on
`upsertLoan` after an accepted offer, or through the manual "Loan id / Add loan"
input in `LoanArea.tsx`. Reloading forgets everything, and the empty state
reads "No loan in this session yet." There is **no `eth_getLogs` call anywhere
in the repository** (grep over `apps`, `packages`, `scripts` returns nothing),
so the wallet's on-chain loans are never discovered.

**(c) Nothing says what to do next at the top level.** Each loan detail has a
"Your next action" card (ten variants in `LoanArea.tsx`, lines 1053-1350). There
is no cross-loan attention queue, no ordering by urgency and no borrower or
lender summary. The Overview shows four fixed stat cards computed from the
session book: "Loans tracked", "Total principal" (primary token only), "Active
loans" and "Wallet". It does not separate borrower from lender, does not
compute outstanding, repaid, interest expected or withdrawable, and does not
break money down per token.

## Which Step 14 features already exist

| Feature | Status | Where |
|---|---|---|
| Role from the wallet's decoded bytes | EXISTS | `ROLE_OF` in `LoanArea.tsx`; `evmAddressOfBech32` in `packages/chain-client` |
| Status chips with text, not colour alone | PARTIAL | `statusChip` in `LoanArea.tsx` covers Repaid/Cancelled/Expired/Refunded, overdue and UNKNOWN; it does not produce "Waiting on you" or "Waiting on them" |
| Per-loan stepper | EXISTS | `LoanArea.tsx`, lifecycle stepper from proven state |
| Per-loan next action card | EXISTS | `LoanArea.tsx`, role and state specific, one card per state |
| Terms and money panel | EXISTS | `LoanArea.tsx`, principal, interest, total, repaid, outstanding, withdrawable |
| Terms match against `termsOf` | EXISTS | loan controller `COMMITMENT_MISMATCH` / `SIGNED_TERMS_MISMATCH` gate, rendered in `LoanArea.tsx` |
| Timeline of chain events | PARTIAL | only this session's transaction records; no event log fetch |
| Transactions list and export | EXISTS | `TxRecord` list in `LoanArea.tsx` |
| Request form, offer composer, evaluation, confirmations | EXISTS | `negotiation/BorrowerArea.tsx`, `negotiation/LenderArea.tsx`, `packages/negotiation` |
| Verified relay inbox | EXISTS | `RelayClient.getInbox`, `listInbox` in `negotiation/session.ts` |
| Verified relay outbox | **ABSENT** | no `/v1/outbox` server route, no client method |
| `GET /v1/health` | **ABSENT** | `apps/api/src/server.ts` has nine routes, none is health |
| Loan discovery from the chain | **ABSENT** | no `eth_getLogs`, no deployment block number |
| Attention queue across deals | **ABSENT** | per-loan cards only |
| Borrower and lender KPI groups | **ABSENT** | four fixed stat cards |
| Loans page with tabs, filters and search | **ABSENT** | one list, no tabs or search |
| Requests page | **ABSENT** | negotiation lives inside the loan route |
| Readiness page | **ABSENT** | no route, no component |
| Single shell with a narrow-screen menu | **ABSENT** | two shells, no menu button |
| 10 s refresh with a "last updated" label and stale marking | PARTIAL | `LoanArea.tsx` refreshes every 10 s; no last-updated time and no stale marker |
| Approximate countdowns from the chain clock | PARTIAL | `countdown(deadline, now)` exists but uses the local clock only |
| Per-token money display, never summed | PARTIAL | principal sum is limited to the primary token, but KPI groups do not exist |
| Privacy footprint row for inbox/outbox queries | **ABSENT** | `FOOTPRINT_ACTIONS` has 14 rows, none for reading the relay |
| A dashboard model package | **ABSENT** | no such package under `packages/` |
| A loan discovery package | **ABSENT** | no such package under `packages/` |

## `apps/web/public/deployment.json`

```json
{
  "format": "loanshark-deployment-config-v1",
  "chainId": 9800,
  "settlement": null,
  "tokens": [
    {
      "label": "fUSD (fest)",
      "address": "0x97143B771D34ddb9130b807b135Ae675A5a963CA",
      "decimals": 6
    }
  ]
}
```

`settlement` is `null`, so discovery cannot start and every money action stays
disabled in the shipped configuration. **There is no deployment block number
field.** Step 14 needs one; without it, discovery must report UNKNOWN with an
instruction rather than scanning from block zero. The owner's own deployment
record in `docs/evidence/phase-06-owner-deploy.*` is owner-supplied and was not
used as configuration.

## Relay surface

`apps/api/src/server.ts` routes: `POST /v1/envelopes`, `GET /v1/envelopes/:id`,
`GET /v1/inbox/:walletAddress`, `POST /v1/cards`, `GET /v1/cards/:sealAddress`,
`POST /v1/bindings`, `GET /v1/bindings/:walletAddress`, `POST /v1/confirmations`,
`GET /v1/confirmations/:loanId`. All responses are metadata or public records;
no endpoint returns ciphertext with a plaintext body and none verifies a
signature. `InboxItem` carries `id`, `kind`, `loanRef`, `senderW`, `recipientW`
and `createdAt` only.

## Storage

`grep` for `localStorage`, `sessionStorage` and `indexedDB` over
`apps/web/src` returns only `apps/web/src/vault/vault.ts`, which stores the one
AEAD record. No loan, token or session data is persisted, and no cookie is
used.

## What this means for Step 14

The work is real, not a restyle:

1. One shell must replace both `.topbar` and `.dash-sidebar`; the cream
   `--dash-*` block is removed rather than overridden.
2. Discovery must be built from scratch: deployment block number, probed log
   range, two `LoanProposed` queries by indexed party, per-loan state reads and
   lifecycle event queries, plus a relay outbox.
3. The attention queue and per-role KPIs need a pure model package so they can
   be tested without a browser or a chain.
4. Everything above must reuse the existing controller, forms, evaluator,
   confirmation verifier and privacy notices. The audit found no duplicate of
   those, so they can be moved rather than rebuilt.

## ASSUMPTIONS

- The prompt says "Steps 11 to 13 may or may not have produced parts of this".
  The audit found no Step 13 at all; it is treated as absent rather than
  partially built.
- The owner's deployment evidence files are historical records. Nothing in them
  is promoted into `deployment.json` by this step, because the settlement
  address and block number must come from the owner's own config write.
- The `#/loans` Overview is counted as the existing Overview for the audit. Step
  14 replaces it with a shell route rather than adding a second one.
