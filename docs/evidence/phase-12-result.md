# Step 12 result: the landing page

Recorded 2026-11-28. This phase sent no transaction and signed nothing live. No
mnemonic, private key or recovery material was read, printed, read from disk or
stored. The page was not opened in a browser: every visual statement is PENDING
in `docs/evidence/phase-12-owner-checklist.md`.

## Precondition

Step 11 was committed at `a19c5e0`. Hash routing and the `#/` placeholder route
were present. The only working-tree change at the start was the owner's
deployment evidence under `docs/evidence/phase-06-*`, which this phase did not
touch.

## What was built

- **Vendored engine.** `packages/ascii-sharks` is an unmodified copy of
  ascii-sharks at commit `fff1af0a4d1ba6315d02982bd904b83ca016a14e` (MIT,
  copyright (c) 2026 drewdi), resolved with `git ls-remote` and confirmed with
  `git rev-parse HEAD`. Seven source files plus the upstream `LICENSE`;
  `src/react.tsx` was not copied. `VENDORED.md` records the hashes. The only
  difference is a package-local tsconfig that turns off
  `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`; no source line
  changed.
- **Fonts.** Major Mono Display 400 and JetBrains Mono 400/600, exact-pinned
  Fontsource 5.3.0, latin woff2 only, emitted as three files with
  `assetsInlineLimit: 0`. OFL-1.1 was added to the reviewed licence allowlist.
  The production CSP did not change: `font-src 'self'` was already there.
- **Landing at `#/`.** Hero (about 70 vh, clear-centre canvas, four-shark cast,
  pointer flee, lazy load, teardown on unmount, pause toggle with
  `aria-pressed`), seven steps with a private and a public tag each, the
  privacy table generated from `@loanshark/privacy-footprint`, a status block
  driven by `deployment.json`, a typed `LANDING_STATUS`, credits and a footer.
  A skip link, a `main` landmark and visible focus outlines are in the shell.
- **Wordmark.** `apps/web/src/Wordmark.tsx`, lower-case, Major Mono Display,
  links to `#/` from the top bar on every route.
- **Status rules.** `PROVEN ON DIANA` is refused unless the named evidence file
  exists and is non-blank; a test enforces it. Nothing in this phase is marked
  proven, and every item defaults to its honest current state.
- **Built-output checks.** `scripts/check-web-bundle.mjs` now fails on an
  unexpected external URL in the landing or engine chunk, on `eval`, on a lost
  `font-src 'self'`, and on a missing font file.

## Measured results

Commands run on Windows, Node 26.13.0, pnpm 12.21.0.

| Check | Result |
|---|---|
| `pnpm test` | vitest **416 passed, 1 skipped** (48 files, 1 skipped); Hardhat **66 passing**; exit 0 |
| `pnpm test-counts` | matches the runner |
| `pnpm lint` | exit 0 |
| `pnpm typecheck` | exit 0 (including the vendored package) |
| `pnpm format:check` | exit 0 |
| `pnpm licence-check` | exit 0, 189 installed packages; OFL-1.1 reviewed with its conditions |
| `pnpm --filter @loanshark/web build` | entry **579,441 B**; landing **9,789 B**; engine **34,900 B**; loan area 96,019 B; all JS 720,149 B; CSS 9,821 B; html 1,279 B |
| `pnpm --filter @loanshark/web check:bundle` | passed: entry under 600 KiB, all JS under 900 KiB, 3 woff2 files, no unexpected URL |

### Split by what the test exercises

| Kind | Count | Where |
|---|---|---|
| MOCK engine and MOCK fetch in jsdom | 9 | `apps/web/test/landing.test.tsx` |
| Static source and evidence checks | 6 | `apps/web/test/landing-static.test.ts` |
| Static scan of the vendored copy | 3 | `packages/ascii-sharks/test/vendored.test.ts` |

Compared with the end of Step 11 (398 passed), the suite gained 18 vitest tests.
The Hardhat suite is unchanged at 66.

### Bundle and font sizes

Before Step 12 the entry chunk was 579,604 bytes and there was no landing or
engine chunk, because the route was a placeholder. After:

| Asset | Bytes |
|---|---|
| Entry `index-*.js` | 579,441 |
| Landing async chunk | 9,789 |
| Engine async chunk | 34,900 |
| Loan area async chunk | 96,019 |
| All JavaScript | 720,149 |
| CSS | 9,821 |
| `index.html` | 1,279 |
| `major-mono-display-latin-400-normal.woff2` | 17,512 |
| `jetbrains-mono-latin-400-normal.woff2` | 21,168 |
| `jetbrains-mono-latin-600-normal.woff2` | 21,860 |
| Fonts total | 60,540 |

No budget changed. The entry went down 163 bytes and the caps stayed at 600 KiB
and 900 KiB.

## Vendoring scan

Run over `packages/ascii-sharks/src` with ripgrep on 2026-11-28, and enforced by
`vendored.test.ts`:

| Pattern | Result |
|---|---|
| `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` | none |
| `eval(`, `new Function` | none |
| `localStorage`, `sessionStorage`, `indexedDB` | none |
| `innerHTML` | none |
| `http://`, `https://` | none |
| React import | none |

## What is NOT built

- No browser run and no Lighthouse score. Contrast over the moving canvas, the
  1440 px and 390 px layouts, pointer flee, the off-screen pause, keyboard order
  and console cleanliness are unverified. The owner checklist is blank.
- No live deployment is written into the page by this phase.
  `apps/web/public/deployment.json` still has `settlement: null`, so the live
  block says "contracts: not deployed" by default; your own deployment is read
  only if that file is written by `scripts/write-deployment-config.mjs`.
- No address deep link. Only the verified explorer home is linked.
- The repository footer link is absent unless `VITE_REPO_URL` is set at build
  time.
- No other pages: the landing is one route; setup, loans and diagnostics are
  unchanged apart from the wordmark and the shell.

## ASSUMPTIONS

- The CSP was expected to gain `font-src 'self'`; it already had it from
  ADR-0012. The before and after are identical and recorded rather than
  presented as new work.
- The pause toggle re-creates the engine with `still: true` instead of adding a
  pause API to the vendored copy, because modifying upstream was avoidable. The
  consequence is that "play" cannot override the OS reduced-motion setting; that
  is listed in the README limitations.
- The engine chunk is named `dist-*.js` by Vite because it comes from the
  package's compiled `dist`. The bundle check identifies it by that prefix.
- `LANDING_STATUS` is a typed constant in the app, not data fetched at runtime.
  Its evidence paths are checked by a test, not by the browser.
- The four-shark cast (`hammerhead` 0.92, `mako` 0.74, `nurse` 0.96, `classic`
  0.82) and the fish counts (60 narrow, 200 otherwise) are presentation choices,
  not measured performance tuning.

## Commits

- `191f98f` docs(adr): decide the hero, fonts, performance and honesty rules
- `03dd065` feat(hero): vendor ascii-sharks at a pinned commit
- `d40f8ae` feat(landing): self-host the two faces as emitted woff2 files
- `a837064` feat(landing): replace the placeholder with the product page
- `e772c4f` build(web): compile the vendored engine and split it from the page
- `143590b` test(landing): cover the hero, the status rules and the built page
- one docs commit for this report and the index updates

## Owner commands

```powershell
pnpm --filter @loanshark/web build
pnpm --filter @loanshark/web preview
# open http://localhost:4173/#/ and fill docs/evidence/phase-12-owner-checklist.md

pnpm test
pnpm lint
pnpm typecheck
pnpm format:check
pnpm docs:check
pnpm licence-check
pnpm --filter @loanshark/web check:bundle
```

## Confirmation

No secret was read, printed, read from disk or stored. No recovery phrase,
private key or seed was requested. No transaction was signed or sent and no
contract was deployed by this repository.
