# Step 12b result: the plain-language privacy summary and the full-table route

Recorded 2026-11-29. This phase sent no transaction, signed nothing, deployed
nothing and changed no data in `packages/privacy-footprint`. No mnemonic,
private key or recovery material was read, printed, read from disk or stored.
The page was not opened in a browser: every visual statement remains PENDING in
`docs/evidence/phase-12-owner-checklist.md`.

## Precondition

Start commit `57f647c` on `main`. `git status --porcelain` listed only the
owner's `docs/evidence/phase-06-owner-deploy.md` and
`docs/evidence/phase-06-owner-deploy.json` edits plus the untracked `.agents/`
directory and `skills-lock.json`. All four were left untouched.

## What changed

### 1. `#/` says it in three cards, not fourteen rows

`apps/web/src/landing/Landing.tsx` no longer renders a table. The section under
`id="privacy"` renders the heading "What's private, and what isn't", the line
"Encryption protects what you write. It does not hide that a loan happened.",
and three cards:

| Card | What it says |
|---|---|
| Only the two of you can read it | the request (amount, purpose, repayment plan, notes) and the offer (interest, due date, deadlines) are sealed on your own device; the server only stores scrambled data |
| The relay server can see who and when | which wallet sent a message to which wallet, at what time and roughly how big it was; not what it says |
| Everyone can see the blockchain part | wallet addresses, the loan amount and interest, the dates and every payment; terms are public once a loan is proposed; private transfers are not claimed |

The copy is a typed constant, `PRIVACY_SUMMARY`, in
`apps/web/src/landing/privacy-summary.ts`, not JSX text. Below the cards is the
link "Full details for every action" to `#/privacy`.

The copy contains none of `qor1`, `keccak`, `SHA`, `ML-KEM`, `calldata` or
`loanId`. A test refuses those words and requires the exact sentence
"We do not claim private transfers."

### 2. `#/privacy` renders the full generated table

`apps/web/src/landing/PrivacyPage.tsx` renders `FOOTPRINT_ACTIONS` unchanged:
one row per action, the module's own label in the row header and the module's
four lists in the cells. Nothing is copied by hand and the module was not
edited.

The route is `#/privacy` in `apps/web/src/router.ts`, reached from the landing
link and from the top-bar nav. It is a separate lazy chunk in `App.tsx`
(`PrivacyPage-*.js`), so the entry chunk does not grow. The page carries the
shared `Wordmark`, the link "back to the home page", an intro, a visible
`<caption>` stating it is the technical reference, a sticky header row inside
`.privacy-table-scroll`, cell padding of 14px/16px, and table text at 14px.
Horizontal scrolling is confined to the wrapper (`overflow-x: auto` on a
`max-width: 100%` container); the page itself has no horizontal overflow.

### 3. The landing palette is navy and teal only

The paper-and-olive block from the Step 12a addendum was replaced, not
overridden: `apps/web/src/app.css` now has a single landing theme block whose
variables are:

| Variable | Value | Used for |
|---|---|---|
| `--landing-bg` | `#090917` | page and hero stage |
| `--landing-surface` | `#0d0d20` | cards, step cards, status items |
| `--landing-surface-2` | `#12122a` | raised panels and hover states |
| `--landing-ink` | `#e8eaf6` | headings and body text |
| `--landing-soft` | `#c3c7dd` | secondary body text |
| `--landing-faint` | `#a9acc4` | muted text and evidence paths |
| `--landing-teal` | `#40e0d0` | links, accents, primary buttons |
| `--landing-line` | `#2a2b45` | borders |

`apps/web/src/landing/Hero.tsx` now constructs the engine with `theme: "dark"`,
so the canvas does not paint a light stage under a dark page. Body copy is 16px
or larger (section ledes 17px, cards and steps 16px, footer 16px) and paragraph
line length is capped between 46ch and 70ch.

Contrast was computed, not eyeballed, from the declared pairs
(`apps/web/test/landing-theme.test.ts`):

| Pair | Ratio | Requirement |
|---|---|---|
| ink on bg | 16.49:1 | AA 4.5:1 |
| soft on bg | 11.79:1 | AA 4.5:1 |
| faint on bg | 8.83:1 | AA 4.5:1 |
| teal on bg | 12.03:1 | AA 4.5:1 |
| ink on surface | 16.00:1 | AA 4.5:1 |
| soft on surface | 11.44:1 | AA 4.5:1 |
| faint on surface | 8.57:1 | AA 4.5:1 |
| ink on surface-2 | 15.30:1 | AA 4.5:1 |
| teal on surface-2 | 11.16:1 | AA 4.5:1 |
| bg on teal (button label) | 12.03:1 | AA 4.5:1 |

The same test reads the landing CSS block and fails if any of the earlier paper
values (`#f7f6f3`, `#fbfaf7`, `#ffffff`, `#f1eee3`, `#eef1e1`, `#eeece2`,
`#e8ecd5`, `#f5efdd`, `#eef2e2`) reappears, and if a named body-copy rule drops
under 16px.

## Measured results

Commands run on Windows, Node 26.13.0, pnpm 12.21.0.

| Check | Result |
|---|---|
| `pnpm test` | vitest **437 total, 436 passed, 1 skipped** (50 files); Hardhat **66 passing**; exit 0 |
| `pnpm test-counts` | vitest 436 passed (1 skipped), hardhat 66; matches the runner |
| `pnpm lint` | **exit 1**, 3 errors, all pre-existing `lint/a11y/useValidAnchor` in `apps/web/src/loans/LoanArea.tsx` lines 461, 552 and 588, which this step did not touch; no error in any file this step changed |
| `pnpm typecheck` | exit 0 |
| `pnpm format:check` | exit 0, 210 files |
| `pnpm docs:check` | exit 0, every documented path exists, every evidence file is listed, every count matches |
| `pnpm --filter @loanshark/web build` | exit 0 |
| `pnpm --filter @loanshark/web check:bundle` | passed: entry under 600 KiB, all JS under 900 KiB, CSS under 48 KiB, 3 woff2 files, no unexpected URL |

### Split by what the test exercises

| Kind | Count | Where |
|---|---|---|
| jsdom with MOCK engine loader and MOCK fetch | 11 | `apps/web/test/landing.test.tsx` |
| jsdom against the real footprint module, no mock | 3 | `apps/web/test/privacy-page.test.tsx` |
| Static source, constant and evidence checks | 8 | `apps/web/test/landing-static.test.ts` |
| Static CSS checks with computed contrast | 13 | `apps/web/test/landing-theme.test.ts` |
| Real in-process Hardhat chain, unchanged | 66 | `packages/contracts/test` |

Compared with the end of Step 12a (416 passed in 48 files), the suite gained 20
passing tests and 2 files. `apps/web` now runs 136 tests in 15 files. No real
chain, relay or wallet call was added; nothing in this step is mocked for
convenience beyond the engine and the deployment-config fetch that already
existed.

### Bundle sizes

| Asset | Bytes |
|---|---|
| Entry `index-*.js` | 579,792 |
| Landing async chunk | 14,110 |
| Privacy reference chunk | 1,896 |
| Engine async chunk | 34,900 |
| Loan area async chunk | 101,834 |
| All JavaScript | 732,532 |
| CSS | 34,994 |
| `index.html` | 1,279 |

The entry chunk grew by 351 bytes, from 579,441 at Step 12. No budget changed
(600 KiB entry, 900 KiB total, 48 KiB CSS). The new route is 1,896 bytes and is
loaded only on `#/privacy`.

## What is NOT built or verified

- No browser run, screenshot or Lighthouse score. The navy and teal layout, the
  card grid at 1440 px and 390 px, the sticky header inside the table wrapper
  and the dark hero canvas were not observed.
- The contrast test measures the declared CSS pairs. It does not measure text
  drawn over the moving canvas, and it does not cover the decorative border and
  hover colours.
- No change to `packages/privacy-footprint`, the contracts, the frozen vectors
  or the AAD/agreement encodings. `git diff --stat 57f647c` lists none of them.
- The loans dashboard route keeps its own palette, which this step did not
  touch; the instruction scoped the palette change to the landing sections.

## ASSUMPTIONS

- The instruction says "the shared dark navy and teal variables from the hero",
  but after the Step 12a addendum the hero was paper and olive, and the navy and
  teal variables lived in the product shell. I read the instruction as "the
  landing must use the shell's navy and teal, with no light panel", so the hero
  also changed: `theme: "dark"` in the engine options and a navy pool gradient.
  This is the largest visual change in the step and it is recorded here rather
  than presented as a literal reading.
- The `#/privacy` route hides the product top bar and uses its own wordmark plus
  a back link, matching the landing rather than the diagnostics shell. It keeps
  the testnet banner.
- The table's first column heading is "encrypted off-chain" instead of the
  landing's old "encrypted", to match the footprint field name. The data and
  labels in the cells are unchanged.
- The table uses 14px cells to meet the "at least 14px" rule while keeping five
  columns readable; the landing's body copy uses the stricter 16px rule.
- The dark palette is applied to the landing only. The loans dashboard, setup and
  diagnostics routes were outside the requested scope.

## Commits

- `0ef70a1` feat(landing): replace the privacy table with three summary cards
- `872e631` feat(privacy): move the full footprint table to #/privacy
- `f04e36b` style(landing): move every section to the navy and teal palette
- this commit: tests, docs and this report

## Owner commands

```powershell
pnpm test
pnpm lint
pnpm typecheck
pnpm format:check
pnpm docs:check
pnpm --filter @loanshark/web build
pnpm --filter @loanshark/web check:bundle
pnpm --filter @loanshark/web preview
# open http://localhost:4173/#/ and http://localhost:4173/#/privacy
```

## Confirmation

No secret was read, printed, read from disk or stored. No recovery phrase,
private key or seed was requested. No transaction was signed or sent and no
contract was deployed by this repository.
