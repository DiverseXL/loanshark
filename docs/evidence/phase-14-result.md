# Step 14 result: one shell, discovery, and what is built

Recorded 2026-11-30. Start commit `6cb401d`; the audit is
`docs/evidence/phase-14-audit.md`. This file records what Step 14 changed, what
it measured, and what it did not build. It contains no demo or sample data.

## What was built

| Task | Result | Where |
|---|---|---|
| 0 audit | DONE | `docs/evidence/phase-14-audit.md` |
| 1 ADR, deployment block, footprint row | DONE | `docs/adr/0022-unified-dashboard.md`, `apps/web/src/negotiation/deployment.ts`, `apps/web/public/deployment.json`, `scripts/write-deployment-config.mjs`, `packages/privacy-footprint/src/actions.ts`, `docs/PRIVACY_FOOTPRINT.md` |
| 2 relay outbox and health | DONE | `apps/api/src/server.ts`, `apps/api/src/storage.ts`, `packages/relay-client/src/client.ts`, `apps/api/test/server.test.ts` |
| 3 dashboard model | DONE | `packages/dashboard-model` and its 33 tests |
| 4 discovery | DONE (chain) | `packages/loan-discovery`, 13 MOCK-RPC unit tests, 6 REAL Hardhat tests in `packages/contracts/test/discovery.test.ts` |
| 5 one shell, theme, Overview | DONE | `apps/web/src/shell/AppShell.tsx`, `apps/web/src/dashboard/Overview.tsx`, `apps/web/src/app.css`, `apps/web/src/App.tsx` |
| 6 role-aware loan detail | PARTIAL - see NOT BUILT | `apps/web/src/loans/LoanArea.tsx` routed inside the shell and seeded from discovery |
| 7 Loans and Requests pages | PARTIAL | Requests page built (`apps/web/src/dashboard/RequestsPage.tsx`); the Loans tab/filter/search table is NOT BUILT |
| 8 Setup, Diagnostics, Readiness in the shell | DONE | `apps/web/src/App.tsx`, `apps/web/src/dashboard/ReadinessPage.tsx` |
| 9 responsive, accessible, honest states | DONE for the shell and Overview | `apps/web/src/app.css` (860 px and 420 px breakpoints, focus rings, reduced motion), `apps/web/test/shell-theme.test.ts` |
| 10 tests and bundle | DONE | `apps/web/test/shell.test.tsx`, `apps/web/test/overview.test.tsx`, `apps/web/test/shell-theme.test.ts`; bundle check passes |
| 11 owner checklist and docs | THIS FILE | `docs/evidence/phase-14-owner-checklist.md` and the docs updates |

## Measured counts

`pnpm test` at the end of Step 14:

| Suite | Result | Real or mock |
|---|---|---|
| Vitest | 500 passed, 1 skipped, in 172 files | Mixed; each file labels its mocks |
| Hardhat contract tests | 72 passing | REAL in-process EVM |
| New Step 14 Vitest tests | 33 dashboard model + 13 discovery + 5 shell + 8 Overview + 3 shell theme = 62 | MOCK data/RPC, labelled |
| New Step 14 Hardhat tests | 6 | REAL contracts, real TestUSD |

The baseline at `6cb401d` was 436 passed and 66 Hardhat passing, so Step 14
adds 64 Vitest tests (62 new plus the outbox/health cases) and 6 Hardhat tests.

## Bundle

Measured by `pnpm --filter @loanshark/web check:bundle` on the production build:

| File | Bytes |
|---|---|
| entry `index-CXW_iBgR.js` | 635,621 |
| `LoanArea-*.js` (async) | 56,014 |
| `dist-*.js` (async) | 34,900 |
| `LenderArea-*.js` (async) | 15,555 |
| `Landing-*.js` (async) | 14,107 |
| `Overview-*.js` (async) | 10,486 |
| `RequestsPage-*.js` (async) | 3,143 |
| `ReadinessPage-*.js` (async) | 2,245 |
| `PrivacyPage-*.js` (async) | 1,894 |
| CSS | 44,064 |
| all JS | 773,965 |

The entry budget was raised deliberately from 600 KiB to 680 KiB and recorded
in ADR-0022. The dashboard pages are async chunks; the shared model and
discovery layer load with the app because the shell shows the attention count
and the loan list seeds from discovery.

## The probed log range

The range probe is tested two ways: a MOCK RPC that rejects ranges over 250
blocks, where the probe halves 1000 -> 500 -> 250 and records 250
(`packages/loan-discovery/test/discovery.test.ts`), and the REAL in-process
Hardhat network, where the configured maximum of 100 was accepted and every
chunk was read. **No Diana range was measured in Step 14.** The value the live
app records is whatever the RPC accepts; it is shown on the Readiness page.

## NOT BUILT

These are not claimed:

1. **The new negotiation-aware loan detail (Task 6).** `#/loans/:id` renders
   the existing role-aware `LoanArea` inside the shell, seeded with discovered
   loans. It does not yet: render a negotiation by `requestId`, show a
   chain-event timeline from `fetchActivity`, or compare the signed terms to
   `termsOf` field by field in a dedicated panel. The existing detail keeps its
   session transaction list, role badge, stepper and per-state action card.
2. **The Loans page with tabs, filters and search (Task 7).** Only the Requests
   page was built.
3. **Attention rules that need an opened offer or confirmations.** Discovery
   composes chain loans and relay metadata. The Overview passes no opened offers
   or confirmation evidence, so the borrower "Review the offer" and the lender
   "Confirm the agreement" rules are tested in the model but not wired to the
   page. A loan that is discovered has `termsMatch: unknown` until the detail
   path compares signed terms.
4. **A live two-party run.** No transaction was sent, no signature was made and
   no live display was observed. The owner checklist is blank.
5. **The per-role KPI `next due date` uses the block timestamp** but the sidebar
   QOR figure is the EVM-lane balance and is labelled as such; a separate native
   QOR balance read is not verified in this repository.

## No secret was read, printed or stored

The agent read no mnemonic, private key or recovery code. No seed phrase was
requested. All Step 14 data is public chain data or relay metadata. The only
browser storage touched in the web app remains the vault module, unchanged.

## Commits

```
d39ee92 docs(step14): record the routes, layouts and existing features audit
0980704 docs(step14): record the dashboard ADR and the relay-read footprint
8077441 feat(relay): add the outbox and health endpoints
b1ac406 feat(dashboard-model): add roles, chips, attention and per-token KPIs
047c1bd feat(discovery): find a wallet's loans from indexed LoanProposed logs
70ad50d feat(dashboard): one shell, a discovery-driven overview and real routes
e67e0b2 test(dashboard): cover the one shell, the overview and the token contrast
00616b5 style(dashboard): format the Step 14 sources
```

## ASSUMPTIONS

- The dashboard Overview is `#/overview`; the landing keeps `#/`. The audit
  treated the old `#/loans` overview as the Overview to replace, but `#/` is the
  public landing page and moving it would break its links.
- The QOR figure in the wallet block is `eth_getBalance` on the EVM lane and is
  labelled "QOR (EVM lane)". No repository file verifies a separate native
  balance method.
- Reading the inbox and outbox is recorded as one footprint action (`read-relay`)
  because both tell the relay the same things.
