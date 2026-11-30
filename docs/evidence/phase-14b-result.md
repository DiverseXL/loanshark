# Step 14b result: dashboard visual revamp and shell fix

Recorded 2026-11-30. Presentation only: no contract, frozen vector, AAD,
agreement or confirmation encoding changed, and no package under
`packages/dashboard-model`, `packages/loan-discovery`, `packages/loan-controller`
or `packages/negotiation` changed behaviour.

Contract for the whole step: no transaction was sent and nothing was signed
live; no seed phrase, private key or recovery code was read, printed or stored.

Start commit: `7ecd207` (the Step 14b audit). The working tree carried an
in-progress token and Instrument Serif change from the same task; it was
finished rather than restarted.

## Commits

| Commit | Task |
|---|---|
| `0ed0649` | Task 1: colour, type and spacing tokens and Instrument Serif |
| `961c34b` | Task 2: the one shell, header and banner slot; LoanArea chrome removed |
| `dd5ce91` | Task 3: the Overview KPI row and action queue |
| see `git log` | Task 4: Loans and Requests pages; the detail split |
| see `git log` | Task 5: the loan detail in the shell header |
| see `git log` | Task 6: Setup as a linked checklist |

## Task 0: audit

`docs/evidence/phase-14b-audit.md` records the route table, the duplicate
`LoanArea` sidebar/nav/h1, the data hooks, the CSS tokens, the landing
`#/loans` target and the accepted design plan. No code changed in Task 0.

## What was built

- `apps/web/src/app.css`: one token set on `:root`, the type scale
  (40/44, 34/38, 18/24, 15/22, 13/18, 12/16), the radius scale (16/10/999) and
  the 4-to-48 spacing scale. Instrument Serif is declared once, latin woff2
  only, self-hosted; the CSP still uses `font-src 'self'`.
- `apps/web/src/shell/AppShell.tsx`: 240px sidebar with the Major Mono
  wordmark, a TESTNET pill, six nav items with `aria-current` and a teal
  indicator, and the wallet pinned at the bottom (Connect Wallet when
  disconnected). The header has the mono breadcrumb, the serif h1, the four-state
  status pill, Refresh with `updated`/`stale since`, and a banner slot.
  `apps/web/src/App.tsx` supplies the exact testnet notice, the mismatch
  explanation and the pill state from the existing chain and identity guards.
- `apps/web/src/dashboard/Overview.tsx`: ACTIVE LOANS, YOU OWE, YOU HAVE LENT
  and WALLET cards (per-token lines, never summed); Needs your action; Get
  started (three numbered steps, replaced by Next deadlines once setup is
  complete); Your loans with a text status chip; Recent activity newest first.
- `apps/web/src/dashboard/LoansPage.tsx` and `LoanTable.tsx`: All, Borrowing and
  Lending tabs; Needs action, Active and Closed filter; search over loan id and
  counterparty; rows link to the detail.
- `apps/web/src/dashboard/RequestsPage.tsx`: received and sent negotiations,
  each with Review the offer, Review the checks or Open the forms; New request
  opens the existing form in a right-hand panel.
- `apps/web/src/loans/LoanArea.tsx`: the list, sidebar, stats and headings are
  removed; the file now renders the detail only. The shell titles it
  `Loan with <counterparty>` and breadcrumbs `LOANS / <short id>`.
- `apps/web/src/negotiation/SetupArea.tsx`: the duplicate title and testnet
  strip are removed; the checklist items link to the wallet, seal and records
  sections using the existing status logic.
- `apps/web/test/loans.test.tsx` and `apps/web/test/requests.test.tsx` are new;
  shell, Overview, theme and hygiene tests were extended.

## Measured checks (final run)

| Check | Result |
|---|---|
| `pnpm test` (Vitest) | **527 passed, 1 skipped** in 57 files |
| `pnpm test` (Hardhat, in-process) | **72 passing** |
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | exit 0; 107 warnings, 146 infos (no errors) |
| `pnpm format:check` | 243 files clean |
| `pnpm docs:check` | passes |
| `node scripts/check-web-bundle.mjs` | passes |
| Entry chunk | 637,964 bytes (budget 696,320) |
| Async chunks | 134,704 bytes |
| All JavaScript | 772,668 bytes (budget 921,600) |
| CSS | 54,989 bytes (budget 61,440) |
| Fonts | 4 woff2: Instrument Serif 21,032; JetBrains Mono 400 21,168 and 600 21,860; Major Mono Display 17,512 |

The Step 14 baseline was 500 Vitest and 72 Hardhat; Step 14b adds 27 Vitest
tests and no Hardhat test. Split: the new page and shell tests use MOCK data in
jsdom; the contrast and hygiene tests are static; no new test touches a chain.

## Real versus mock

- REAL, local: the production build and the bundle check read the emitted files.
- MOCK: every new React test builds its `DealsState` or `WalletView` by hand. No
  provider, relay or chain is contacted.
- STATIC: the contrast pairs are computed from `app.css`; the no-sample-data and
  no-inline-colour rules scan the page sources.
- Screenshots are headless Chrome in the disconnected state (below).

## Screenshots

`docs/evidence/phase-14b-screens/` holds each route at 1440x900 and 390x844,
plus the loan not-found state at both widths. Chrome was found at
`C:/Program Files/Google/Chrome/Application/chrome.exe`. The production build
was served with `vite preview` on `http://localhost:4173` and captured with
`--headless=new --screenshot=... --virtual-time-budget=8000`.

They show the disconnected state only: no wallet, no chain data, no live status
pill. Chrome clamps a headless window to about 500 px wide, so the 390x844
captures use `--force-device-scale-factor=1.282051` with a 500x1082 window,
which gives a 390x844 CSS viewport at a larger pixel size. The assistant cannot
judge visual quality; the owner checklist compares them with a real browser.

## NOT BUILT

- The negotiation-aware loan detail: open a negotiation by `requestId`, a
  field-by-field signed-terms comparison, and a chain-event timeline are still
  absent. The detail shows the existing role, stepper, money, next action,
  transactions and evidence export.
- The Requests page lists the matching action but does not perform the offer
  decision or the confirmation steps inside that list; it opens the existing
  forms, where the earlier logic remains.
- The offer and confirmation attention items are computed by
  `packages/dashboard-model` but are not wired to opened offers or confirmation
  evidence in `App.tsx`, as in Step 14.
- No browser-driven test walks every route and counts landmarks; that rule is
  tested at the component level and by the static class audit.

## ASSUMPTIONS

- The status pill treats a ready chain guard plus a matching identity as
  `Live - Diana testnet`; an unavailable or unchecked guard shows
  `Not connected`, because no other pill label is defined for that state.
- Setup is "complete" for the Get started replacement when the wallet, guard,
  seal account and deployed contracts are all present.
- The loan title uses the counterparty from the book's signed terms before the
  chain read completes; if the wallet is not a party, it shows the borrower.

## Limits

See README limitations 67, 68 and 70 to 73. The visual check, the mismatch state
and the connected state are PENDING in
`docs/evidence/phase-14b-owner-checklist.md`, whose fields are blank and
OWNER-SUPPLIED.
