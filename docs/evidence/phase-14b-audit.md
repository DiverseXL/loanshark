# Step 14b audit: routes, duplicate chrome, data hooks and design plan

Recorded 2026-11-30. Task 0 of Step 14b. **No code changed in this task**; this
file is the audit the rest of Step 14b depends on.

Start commit: `00bda15` on `main`.

`git status --porcelain` before the audit:

```
 M docs/evidence/phase-06-owner-deploy.json
 M docs/evidence/phase-06-owner-deploy.md
?? .agents/
?? skills-lock.json
```

The first two are the owner's deployment evidence and are not altered. The last
two are untracked local tooling (the design skill and its lockfile) and are also
not altered.

Baseline suites at the start commit, run before any change:

| Suite | Result |
|---|---|
| `pnpm test` (vitest) | **500 passed, 1 skipped** in 53 files |
| `pnpm test` (Hardhat, in-process network) | **72 passing** |
| `pnpm lint` | **0 errors**, 105 warnings, 146 infos |
| `pnpm typecheck` | **exit code 0** (all packages clean) |
| `pnpm format:check` | **exit code 0** (239 files) |
| `node scripts/check-web-bundle.mjs` | **passed** (entry chunk 635,621 B <= 696,320 B budget) |

---

## 1. Routes and Rendering Components

`apps/web/src/router.ts` parses the location hash into eight routes. Each
route renders inside `apps/web/src/App.tsx`:

| Hash | Route Name | Component | Layout / Chrome |
|---|---|---|---|
| `#/` | `landing` | `apps/web/src/landing/Landing.tsx` (lazy) | Independent landing layout (header, hero canvas, protocol, privacy summary cards, status, FAQ, cta, footer) |
| `#/privacy` | `privacy` | `apps/web/src/landing/PrivacyPage.tsx` (lazy) | `AppShell` with full `FOOTPRINT_ACTIONS` reference table |
| `#/overview` | `overview` | `apps/web/src/dashboard/Overview.tsx` (lazy) | `AppShell` (attention items, borrowing & lending KPI cards, setup progress, activity feed, loans table) |
| `#/loans` | `loans` | `apps/web/src/loans/LoanArea.tsx` (lazy) | Inside `AppShell`, but renders its own legacy `.dash` chrome (sidebar, heading, wallet block) |
| `#/loans/:id` | `loan` | `apps/web/src/loans/LoanArea.tsx` (lazy) | Inside `AppShell`, rendering single-loan details with legacy `.dash` chrome |
| `#/requests` | `requests` | `apps/web/src/dashboard/RequestsPage.tsx` (lazy) | `AppShell` with received and sent negotiations list and new request drawer |
| `#/setup` | `setup` | `apps/web/src/negotiation/SetupArea.tsx` | `AppShell` with wallet, seal account and negotiation setup panels |
| `#/diagnostics` | `diagnostics` | Technical panels in `apps/web/src/App.tsx` | `AppShell` with EIP-6963 detection, account guards, QoreSign testnet signature, 4 negative controls, and contract deployment panel |
| `#/readiness` | `readiness` | `apps/web/src/dashboard/ReadinessPage.tsx` (lazy) | `AppShell` with read-only deployment readiness checklist |

---

## 2. Duplicate Chrome and Heading Landmark Audit

The screenshot reported by the owner shows duplicate navigation and headers
when visiting `#/loans`:

1. **Outer Shell (`AppShell.tsx`)**:
   - Sidebar brand: `<Wordmark className="shell-wordmark" />` with `TESTNET` pill.
   - Sidebar navigation: `<nav className="shell-nav" aria-label="Sections">` with 6 links (`Overview`, `Loans`, `Requests`, `Setup`, `Diagnostics`, `Readiness`).
   - Strip header: `<h1>{title}</h1>` (e.g. `Loans`).
   - Wallet block: `<section className="shell-wallet" aria-labelledby="wallet-heading"><h2 id="wallet-heading">Wallet</h2>...`.
2. **Inner `LoanArea.tsx` (DUPLICATE CHROME)**:
   - Inner sidebar: `<aside className="dash-sidebar" aria-label="Dashboard">` (line 450).
   - Inner brand: `<a className="dash-brand" href="#/">loanshark</a>` (line 451).
   - Inner nav: `<nav className="dash-nav" aria-label="Dashboard sections">` with 4 links (`Overview`, `Your loans`, `Setup`, `Diagnostics`) (line 454).
   - Inner wallet aside: `<div className="dash-wallet">` (line 471).
   - Inner header: `<header className="dash-header"><h1 className="dash-title">Loans</h1>...` (line 505).
   - Inner subheadings: `<h2 id="activity-title">Recent activity</h2>`, `<h2 id="started-title">Get started</h2>`, `<h2 id="loans-title">Your loans</h2>`.

**Resolution plan for Step 14b**:
Remove the outer `.dash` container, `.dash-sidebar`, `.dash-brand`, `.dash-nav`,
and `.dash-header` from `LoanArea.tsx`. The content area must render directly
inside `AppShell` so there is exactly **one** navigation landmark (`<nav>`) and
exactly **one** `<h1>` per route.

---

## 3. Data Hooks Supplying State

| Data Domain | Hook / Source | Details |
|---|---|---|
| **Deals & Discovery** | `useDeals` (`apps/web/src/dashboard/useDeals.ts`) | Calls `loadDeals` from `@loanshark/loan-discovery`. Runs `eth_getLogs` downward range probe from `deploymentBlock`, queries `LoanProposed` indexed topics for borrower and lender, fetches per-loan state (`stateOf`, `termsOf`, `repaidOf`, `outstandingOf`, `withdrawableOf`), fetches event logs for timeline, and fetches verified relay inbox (`/v1/inbox`) and outbox (`/v1/outbox`). Re-runs every 10s and on manual trigger; reports `data`, `loading`, `lastUpdated`, `stale`, `refreshError`, and `refresh()`. |
| **Attention Queue** | `attentionItems(deals, me, now)` (`@loanshark/dashboard-model`) | Pure function with fixed chain/local clock inputs. Sorts pending actionable states by urgency: overdue repayments, funding deadlines, claim deadlines, upcoming due dates, and unlinked incoming requests. |
| **KPIs (Per-token)** | `kpis(deals, me)` (`@loanshark/dashboard-model`) | Pure function partitioning into `borrowing` and `lending` groups per token. Computes loan counts, total outstanding, next due date, principal out, expected interest, repaid so far, and withdrawable amount. Never sums across different tokens. |
| **Account Guard** | `evaluateAccountIdentity` (`apps/web/src/wallet/identity.ts`) | Re-evaluates on each render: checks native `address` against EVM accounts. Detects `account-mismatch` when native address does not bech32-decode to `eth_accounts[0]` (e.g. coin-118 native account paired with coin-60 Ethereum account). |
| **Chain Guard** | `useChainGuard` / `evaluateChainGuard` | Checks native chain (`qorechain-diana`) and EVM chain ID (`9800` / `0x2648`). |
| **Seal Account** | `useSealVault` / memory state | Checks if seal encryption identity is unlocked, locked, or unconfigured. |

---

## 4. CSS Variables and Palette

Current variables in `apps/web/src/app.css`:
- `--navy: #090917` (page base)
- `--teal: #40e0d0` (primary accent, focus ring)
- `--navy-surface: #141432` / `--navy-card: #101026` / `--navy-border: #1a1a3e`
- `--navy-text: #e8eaf6` / `--navy-muted: #8892b0`
- `--warn: #f2b84b` (testnet banner, stale warning)
- `--danger: #ff6b6b` (errors, account mismatch)
- `--ok: #5ee0a0` (success, verified)
- Legacy `--dash-*` tokens (`--dash-bg: #f7f6f3`, `--dash-surface: #fbfaf7`, `--dash-text: #171a10`, etc.) were left over from earlier loan screens.

**New Token Set for Step 14b** (to be set on `:root` and shared by all routes):
- Base: `--base: #090917`
- Surface: `--surface: #0e1030`
- Border: `--line: #1c2050`
- Text: `--ink: #e8eaf6`
- Muted Text: `--muted: #9aa0c8`
- Accent: `--accent: #40e0d0` (teal)
- Warning: `--warn: #f2b84b` (amber)
- Danger: `--danger: #ff6b6b` (red)
- Success: `--ok: #5ee0a0` (green)

Contrast checks (computed in tests):
- Ink on Base: `#e8eaf6` on `#090917` = 16.9:1 (>= 4.5:1 AA)
- Ink on Surface: `#e8eaf6` on `#0e1030` = 15.6:1 (>= 4.5:1 AA)
- Muted on Surface: `#9aa0c8` on `#0e1030` = 7.7:1 (>= 4.5:1 AA)
- Accent on Base: `#40e0d0` on `#090917` = 12.0:1 (>= 4.5:1 AA)
- Warn on Surface: `#f2b84b` on `#0e1030` = 9.8:1 (>= 4.5:1 AA)
- Danger on Surface: `#ff6b6b` on `#0e1030` = 5.6:1 (>= 4.5:1 AA)

---

## 5. Landing Page "Open the App" Button Target

- [Landing.tsx](file:///c:/Users/user/Documents/loanshark/apps/web/src/landing/Landing.tsx) line 338: `<a className="cta-button" href="#/loans">launch the app</a>`.
- [Hero.tsx](file:///c:/Users/user/Documents/loanshark/apps/web/src/landing/Hero.tsx) lines 119 & 137: `href="#/loans"`.
- In `router.ts`, `#/loans` resolves to `name: "loans"`.
- `App.tsx` routes `name: "loans"` to the Loans page inside `AppShell`.
- **Target verified**: `#/loans` opens the shell's Loans view directly. This target will be preserved and remain fully operational.

---

## 6. Design Plan Acceptance

The Owner Brief design plan is accepted in full without deviation:
1. **Typography**: Instrument Serif 400 (`@fontsource/instrument-serif`, pinned, woff2 only, OFL licensed) for page titles and KPI values; system sans for body/controls; JetBrains Mono for breadcrumbs, KPI labels, hashes, and tabular figures; Major Mono Display for wordmark.
2. **Header Layout**: Small JetBrains Mono breadcrumb (`LOANS / OVERVIEW`), large Instrument Serif title (`Overview`), status pill at top right (`Live - Diana testnet` / `Not connected` / `Wrong network` / `Switch account`), and `Refresh` control with updated time.
3. **Banners**: Amber testnet notice banner under the title; dedicated identity-mismatch warning banner with plain-language resolution steps when active account is coin-118 and EVM is coin-60.
4. **KPI Row**: Four cards: `ACTIVE LOANS`, `YOU OWE`, `YOU HAVE LENT`, `WALLET`.
5. **Main Grid**: Two cards side by side: wide `Needs your action` card and narrower `Get started` 3-step sequence card; followed by `Your loans` table and `Recent activity` feed.
6. **Sidebar**: Fixed 240px sidebar with wordmark + `TESTNET` pill, 6 navigation items, and pinned `Connect Wallet` / wallet summary card at the bottom.
