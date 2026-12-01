# Step 14c result: minimal simplification (UI only)

Recorded 2026-12-01. Presentation only: no contract, frozen vector, AAD,
agreement or confirmation encoding changed, and no behaviour changed in
`packages/dashboard-model`, `packages/loan-discovery`, `packages/loan-controller`
or `packages/negotiation`.

Contract for the whole step: no transaction was sent and nothing was signed; no
seed phrase, private key or recovery code was read, printed or stored.

Start commit: `2ff59db` (clean tree, level with `origin/main`). Nothing was
pushed by this step.

## Task 1: navigation

- `apps/web/src/shell/AppShell.tsx`: the sidebar keeps exactly two primary
  items, Home (`#/overview`) and Loans (`#/loans`). The Advanced group is a
  collapsed `<details>` at the bottom of the navigation, above the wallet, with
  the note "For developers and reviewers." and four links: Setup, Diagnostics,
  Readiness, Privacy details. It opens only while an advanced route is active.
- `apps/web/src/dashboard/LoansPage.tsx`: Requests is now a tab of the Loans
  page. The tab is a pair of links (`#/loans`, `#/requests`) so the route stays
  deep-linkable and no second `<nav>` landmark is created. `#/requests` still
  parses and renders the page with the Requests tab selected.
- `apps/web/src/App.tsx`: the `loans` and `requests` routes render the same
  `LoansPage`; the Requests content is passed as the Requests tab view.
- `apps/web/src/router.ts`: the Setup label is "Setup".
- The landing CTA already pointed at `#/overview`; the existing
  `apps/web/test/landing.test.tsx` assertion covers it and was not changed.

## Task 2: the not-connected state

- `apps/web/src/dashboard/LoansPage.tsx` renders only
  `NotConnectedCard` when `me === null`, so Home and Loans show the same single
  card: heading "Connect your wallet to get started", the two-sentence privacy
  and wallet-login text, and the primary button "Connect QoreX wallet".
- No KPI cards, no role tabs, no table and none of the old "Nothing has been
  read yet" or "There is no readable connected wallet" text is rendered in that
  state. A test asserts the absence.
- Home already had this card; the Loans page now matches it.

## Task 3: status pill and banners

- The permanent red `DIANA TESTNET` badge is removed from all three places that
  rendered it: the diagnostics `Panel`, `BorrowerArea` and `LenderArea`.
- `apps/web/src/app.css`: the pill tones are explicit. `.offline` is neutral
  (muted text, normal border), `.live` is teal (text, border and dot),
  `.wrong-network` is amber and `.mismatch` is red. The mismatch banner still
  says "Open QoreX, choose your Ethereum account, then refresh."
- `apps/web/src/dashboard/ReadErrorNotice.tsx` (new): one failed-read notice
  used by Home, Loans and the Requests tab. It shows "We could not read the
  network just now.", a Retry button and the raw reason inside a collapsed
  "Technical details" block. The old `UNKNOWN:` and `STALE:` prefixes are gone
  from those pages' visible text.
- The contracts-not-deployed sentence is unchanged: "Loans are not open yet.
  Money actions are switched off until the contracts are live."

## Task 4: layout bugs

Root cause of both reports: `.shell-content .data-table` has `min-width: 720px`
and the Readiness table was not inside a scroll container. At a 390 px viewport
the grid track grew to the table's min-content width, so the layout viewport
became 778 px wide. The sidebar and the footer kept their 390 px width while the
page was 778 px, which clipped the sidebar at the left edge and cut the footer
off at the bottom. The same widening is what a horizontally scrolled layout does
to the sidebar on any route.

Fixes, all in `apps/web/src/app.css` unless noted:

- `apps/web/src/dashboard/ReadinessPage.tsx`: the table is wrapped in
  `.table-scroll`, so it scrolls inside its own card instead of widening the
  page. `.readiness-page > *` and `.table-scroll` get `min-width: 0`.
- `.overview-page`, `.loans-page`, `.requests-page` and `.readiness-page` get
  `min-width: 0`, and the Requests rows allow their text column to shrink and
  long request references to wrap.
- `.shell` and `.shell-sidebar` use `min-height: 100dvh` / `height: 100dvh`
  after the `100vh` fallback, so the footer is not hidden behind a mobile
  browser's address bar.

Measured with headless Chrome over the built app (`vite preview`), before and
after:

| Route | Viewport | Before: layout width | After: layout width | Footer |
|---|---|---|---|---|
| `#/readiness` | 390x844 (device emulation) | `document.scrollWidth` 778 for a 390 viewport | `scrollWidth` 390 | box 390 wide, visible at the page bottom (page height 1232) |
| `#/readiness` | 1440x900 | 1042 wide at a 1008 inner width (Step 14b build) | 1409 at a 1424 inner width | 93 px box, bottom at the page end |
| `#/overview`, `#/loans`, `#/requests` | 390x844 | 390 | 390 | visible |

The table itself is still 720 px wide inside its own scroll box at 390 px; a
reader scrolls the table sideways. That is intended: the alternative was a
smaller font or a card layout, which this step did not build.

Screenshots: `docs/evidence/phase-14c-screens/` (eight captures, four routes at
1440x900 and 390x844, 388 KiB total). They were taken by a CDP script against
the built `dist` served by `vite preview`; headless Chrome clamps
`--window-size` to 500 px, so the 390 px captures use
`Emulation.setDeviceMetricsOverride` (390x844, mobile). The same script printed
the measured widths above.

## Tests added or changed (MOCK data, labelled)

- `apps/web/test/overview.test.tsx`: two new cases assert the banned jargon is absent from the visible Home text when disconnected and when setup is finished (15 tests; the other 13 unchanged).
- `apps/web/test/shell.test.tsx`: NAV now lists Home, Loans, Setup,
  Diagnostics, Readiness, Privacy details; a new case asserts exactly two
  primary items, one collapsed Advanced `<details>` with the note and four
  links, and no Requests item in the sidebar (9 tests).
- `apps/web/test/loans.test.tsx`: the disconnected case asserts only the
  connect card; new cases cover the Requests tab and its content, the plain
  read-failed notice with a collapsed Technical details block, no second
  navigation or h1, and the banned-jargon absence on the visible page (10
  tests).
- `apps/web/test/requests.test.tsx`: the stale case now asserts the plain
  notice, no `STALE:`/`UNKNOWN:` prefix and the reason inside Technical details;
  a new case asserts no second navigation or h1 (5 tests).
- `apps/web/test/shell-theme.test.ts`: new static cases assert the four pill
  tones, the `100dvh` rules, the four page `min-width: 0` rules plus the
  Readiness `.table-scroll` wrapper, and that `DIANA TESTNET` is gone from the
  three sources that had it (9 tests).
- The Overview exact-text cases for the not-connected card, the undeployed
  notice and the read-failed notice were not changed and still pass against the
  shared notice.

## Commands run (exact results)

| Command | Result |
|---|---|
| `pnpm test` | exit 0. vitest: **536 passed, 1 skipped** in 57 files. Hardhat in-process: **72 passing**. |
| `node scripts/test-counts.mjs` | `test counts: vitest 536 passed (1 skipped), hardhat 72 passing` |
| `pnpm lint` | exit 0. `Checked 245 files`. `Found 106 warnings. Found 146 infos.` No errors. |
| `pnpm typecheck` | exit 0 (all packages). |
| `pnpm format:check` | exit 0. `Checked 245 files in 755ms.` |
| `pnpm docs:check` | exit 0. `docs checker: 78 markdown files`; `all documented paths exist, every evidence file is listed, every count matches`. |
| `pnpm licence-check` | not rerun in this step; no dependency changed. |
| `node scripts/check-web-bundle.mjs` | `bundle check passed`. Entry chunk 637,844 bytes (budget 696,320), async 139,736, all js 777,580 (budget 921,600), CSS 55,965 (budget 61,440), html 1,279 (budget 4,096), exactly four woff2 faces. |
| `cd apps/web && pnpm build` | succeeded; the emitted chunk sizes and the four woff2 faces are the ones listed by the bundle check above. |

## NOT BUILT

- No connected-state visual check. There is no wallet in this environment, so
  the teal pill, the amber pill, the red mismatch pill and the mismatch banner
  are tested as component states and in static CSS, not observed on screen.
- No change to any contract, vector, encoding or package behaviour, as
  required. No negotiation feature was added; the Requests tab renders the
  existing page.
- The Advanced group still opens automatically while an advanced route is
  active. Making it always stay collapsed would hide the active item, so that
  choice was not made.
- The Readiness table keeps a 720 px minimum width and scrolls sideways on a
  phone; no responsive card layout was built.
- The 390 px captures are device emulation in headless Chrome, not a real
  phone. The connected page at either width is PENDING in
  `docs/evidence/phase-14b-owner-checklist.md`.
- `pnpm licence-check` and gitleaks were not rerun: no dependency, lockfile or
  secret-bearing file changed in this step.
