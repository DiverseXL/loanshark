# Evidence index

This index lists every file in `docs/evidence/` and what it does and does not prove. The acceptance authority remains `docs/ACCEPTANCE_MATRIX.md`; this page is a map, not a second set of claims.

Rules used throughout:

- A result file records commands and output from the phase it names. It is not rewritten to look better later.
- A file marked OWNER-SUPPLIED is blank until the owner runs the named steps. An agent cannot fill it.
- Local Hardhat and mock-provider results are labelled as such. No local test is presented as a Diana deployment.
- Where a value is truncated for width, the file says so.

## Result and review files

| File | Date | Kind | What it records | Limit |
|---|---|---|---|---|
| `phase-00-result.md` | 2026-11-16 | Owner console and terminal observations | QoreX provider announcement, hybrid signature shape, on-chain account and KEM state, chain reads | Copied from the owner's session; not produced by a repository script |
| `phase-01-result.md` | 2026-11-16 | Build and test result | Workspace, pinned toolchain, CI workflow, hybrid signature verification against the on-chain key, read-only Diana checks | Live-chain test is gated; CI has not run on GitHub |
| `phase-02-result.md` | 2026-11-17 | Test result | Offline QoreSeal slice: sealing, opening, AAD, signed envelopes, recipient cards and official vectors | Throwaway keys and mocked registry/account clients; no chain call |
| `phase-03-result.md` | 2026-11-17 | Test result | Agreement commitment, `TestUSD`, `LoanSettlement`, lifecycle, boundaries, adversarial tokens and the 200-run invariant | In-process Hardhat network; not deployed |
| `phase-03-gas-stats.json` | 2026-11-17 | Raw tool output | `hardhat-gas-reporter` output for the local settlement suite, deployment sizes included | Local in-process Hardhat network; not a Diana gas measurement |
| `phase-03b-result.md` | 2026-11-17 | Review follow-up result | Settlement review cases, minimum claim window, Diana sampling | Local chain; deadlines depend on Diana block production |
| `phase-03b-block-time.json` | 2026-11-17 | Read-only network run | Raw `eth_getBlockByNumber` requests and responses sampled from the EVM testnet, used for the block-time figure | Five samples only; read-only, no transaction |
| `phase-03b-estimate-gas.json` | 2026-11-17 | Read-only network run | Raw `eth_estimateGas` requests and responses for the settlement actions, sent from a placeholder address | Estimation only; nothing was signed or sent |
| `phase-04-result.md` | 2026-11-17 | Build and test result | Diagnostics app, wallet detection, two chain guards, signing queue, local verification, static hygiene tests | Mock providers except the saved signature fixture; no owner browser run |
| `phase-05-token-scan.md` | 2026-11-17 | Offline analysis | Selector scan of the three saved fest-token runtime codes | Heuristic only; does not establish issuer, mint control or upgradeability |
| `phase-06-result.md` | 2026-11-18 | Build and test result | Two-token allowlist, reproducible manifest, click-only deploy panel, read-only verifier, owner documents | No deployment; every deployment field is blank |
| `phase-06-owner-deploy.json` | 2026-11-27 | Owner-supplied deployment record | The owner's own deploy panel output: chain ids, account, four receipt-confirmed transactions and the TestUSD and LoanSettlement addresses | OWNER-SUPPLIED; the assistant did not send, sign or verify these transactions and does not use the addresses as compiled configuration |
| `phase-06-verify-smoke.md` | 2026-11-18 | Read-only network run | Verifier run against Diana with deliberately wrong addresses; raw JSON-RPC included | A smoke test of failure reporting, **not** deployment evidence |
| `phase-07-licences.md` | 2026-11-18 | Licence review | Every installed licence label, package counts and the allowlist decision | Declared licences only; not legal advice; current lockfile only |
| `phase-07-security.md` | 2026-11-18 | Security review | Full-history secret scan, the QoreSeal-vector allowlist, dependency audit and its accepted advisory, existing static checks | Review, not a penetration test or audit; advisory data is dated |
| `phase-07-ci.md` | 2026-12-01 | CI diagnosis and local reproduction | Run 6 step logs for both failing jobs, the two causes (an unbuilt workspace dependency for `typecheck` and 12 public-data false positives for gitleaks), the fixes, full-history and clean-clone command output, and the allowlist coverage probe | Local reproduction only; no GitHub run since the fix, so CI is not known to be green |
| `phase-08-source-check.md` | 2026-11-19 | Source check | QoreSign and QoreSeal commit pins, the fifteen installed exports actually used, the register-and-send path and the `signMessage` correction | Read from installed packages and published source; no live registration |
| `phase-08-onboarding-dry-run.md` | 2026-11-19 | Read-only network run | Offline derivation for the public test phrase and four raw Diana GET responses | TEST ONLY phrase; no transaction, no signature and no registration |
| `phase-08-browser-panel.md` | 2026-11-19 | Build and static check | Panel 6 source shape, static hygiene checks, production build sizes, CSP and bundle budget | Not opened in a browser; the phrase-erasure claim is a UI claim, not a memory proof |
| `phase-08-result.md` | 2026-11-19 | Phase result | What Step 8 added, measured test and build counts, and the limits that remain | Local and dry-run only; C13 and C14 are PENDING |
| `phase-09b-result.md` | 2026-11-20 | Phase result | Provider evaluation, the domain-separated commitment with old and new vector hashes, the manifest rebuild, the offer evaluator, the preflight and its Hardhat results, the footprint drift test, fail-closed coverage | Local and loopback only; read-only Diana smoke calls; no transaction and no owner-run binding |
| `phase-10-result.md` | 2026-11-26 | Phase result | What Step 10 added, the payload and confirmation tests, the full two-party simulation, measured counts split real and mock, the owner commands and the limits | Local and loopback only; MOCK account client and TEST ONLY wallet signer; no transaction and no live run |
| `phase-11a-result.md` | 2026-11-27 | Phase result | The owner's four console observations (recorded verbatim as OWNER-SUPPLIED), the bech32 decode of both accounts, one read-only account GET, the account guard, the coin-60 signature verification with four negative controls, the measured counts and the limits | The transaction and receipt are owner-supplied and were not queried by this repository; the signature is a saved fixture, not a live capture; the guard is tested with MOCK providers, not in a browser; `pnpm lint` fails on five pre-existing errors outside this step's files |
| `phase-11-result.md` | 2026-11-28 | Phase result | What Step 11 added: the controller pipeline and its guards, the real in-process lifecycle and negative cases, the role-aware shell, the deployment config writer, the explorer decision, measured counts split real and mock, bundle sizes and the limits | Local Hardhat and MOCK component tests; no live transaction, no deployment and no browser run |
| `phase-11-explorer-links.md` | 2026-11-28 | Read-only documentation review | The verified explorer routes, the documented EVM-hash page and its mainnet default, and why no deep link is constructed for an EVM hash | Read-only fetches; no testnet EVM transaction page was opened |
| `phase-12-result.md` | 2026-11-28 | Phase result | What Step 12 added: the vendored engine and its scan, the self-hosted fonts, the landing sections, the generated privacy table, the data-driven status block, measured counts split real and mock, bundle and font sizes and the limits | Local build and jsdom with a MOCK engine; the page was not opened in a browser |
| `phase-12-csp.md` | 2026-11-28 | Policy record | The exact production CSP before and after, and the finding that `font-src 'self'` was already present, so Step 12 added no directive | A record of the file, not a browser enforcement test |
| `phase-14-audit.md` | 2026-11-29 | Audit | Every route, layout and theme in `apps/web`; the existing and missing Step 14 features with paths and tests; how loans are tracked today; the exact contents of `deployment.json` and the missing deployment block number; the relay routes and the storage boundary | Reads the tree at `6cb401d`; no code changed and no browser run |
| `phase-14-result.md` | 2026-11-30 | Phase result | What Step 14 added: the audit, ADR-0022, the deployment block, the relay outbox and health, the dashboard model, log discovery, the one shell and Overview, Requests and Readiness, measured test counts split real and mock, the bundle sizes, the probed range, and the NOT BUILT list | Local only: real in-process Hardhat discovery, MOCK-RPC units and MOCK jsdom; no live transaction and no browser run |
| `phase-14b-audit.md` | 2026-11-30 | Audit | The route scheme in use, duplicate chrome in LoanArea, data hooks, CSS tokens, landing target check, and design plan acceptance | Read-only audit of the tree at `00bda15`; no code changed |
| `phase-14b-result.md` | 2026-11-30 | Phase result | What Step 14b changed: the token and type scales, the rebuilt shell, the Overview KPI row, the Loans and Requests pages, the restyled detail and Setup, measured tests, bundle and font sizes, screenshot method and the NOT BUILT list | Local only: MOCK jsdom tests, static CSS checks and headless screenshots in the disconnected state; no live transaction, no browser wallet and no owner visual check |
| `phase-14b-screens/` | 2026-11-30 | Screenshots | Fourteen headless Chrome captures of each route at 1440x900 and 390x844 (the 390 capture uses a device scale factor; see limitation 72) | Disconnected state only; no wallet, chain data or live status pill. The assistant cannot judge visual quality |
| `phase-14c-result.md` | 2026-12-01 | Phase result | What Step 14c changed: the two-item nav with the collapsed Advanced group, Requests as a Loans tab, the one not-connected card, the four pill tones, the removal of the DIANA TESTNET badge, the shared read-failed notice with Technical details, the layout fixes with before/after widths, the new tests, and the NOT BUILT list | Local only: MOCK jsdom tests, static CSS checks and headless screenshots in the disconnected state; the connected visual state was not observed and no transaction or signature was made |
| `phase-14c-screens/` | 2026-12-01 | Screenshots | Eight headless Chrome captures of Overview, Loans, Requests and Readiness at 1440x900 and 390x844, taken with CDP device emulation because headless Chrome clamps `--window-size` to 500 px. The Readiness pair shows the owner deployment loaded from the runtime config | Disconnected state only; the connected pills and the mismatch banner are not shown. The assistant cannot judge visual quality |
| `phase-14c-verify.md` | 2026-12-01 | Read-only network run | The verifier's raw JSON-RPC record and 11 PASS lines for the owner deployment: chain id, both runtime bytecode hashes against manifest `ec7563f`, `allowedTokens` order, minimum claim window and token metadata | Read-only; no transaction, no signature and no key. The addresses and transaction hashes come from the owner's record, not from this repository |
| `phase-12b-result.md` | 2026-11-29 | Phase result | What Step 12b changed: the three-card plain-language summary replacing the table on the landing, the full table moved to `#/privacy`, the navy and teal palette with ten computed contrast ratios, the measured counts split real and mock, the bundle sizes and the limits | Local build and jsdom with a MOCK engine; the page was not opened in a browser |
| `phase-12-owner-checklist.md` | 2026-11-28 | Owner checklist (blank) | The browser rows and Lighthouse fields the owner fills in: 1440 px and 390 px, motion, pointer flee, off-screen pause, reduced motion, the toggle, keyboard order, console and the status block | OWNER-SUPPLIED; every result field is blank |
| `phase-15-hosting.md` | 2026-12-01 | Hosting readiness | The static build commands, the upload folder, hash routing, the `deployment.json` requirement, the hosted-copy predicate and notice, the root-absolute asset paths found in `apps/web/dist`, and the NOT BUILT list for hosting the relay | No Vercel deployment or build was run; the notice was rendered in jsdom, not observed on a real host; the relay is still loopback-only |
| `fix-relay-fetch-receiver.md` | 2026-12-02 | Repair | The browser `Illegal invocation` on every relay request: the instance receiver in `packages/relay-client/src/client.ts`, the one-line binding fix, the regression test, and the run that shows it fails without the fix | Fix verified by unit test only; not observed in a browser after the change |
| `fix-vercel-output-directory.md` | 2026-12-03 | Repair | The Vercel build that succeeded and then failed with `STATIC_BUILD_NO_OUT_DIR`: the install paths that show the project is rooted at `apps/web`, why `outputDirectory: "apps/web/dist"` resolved to a doubled `apps/web` path, and the app-level `vercel.json` that sets `dist` | Cause inferred from the owner's build log and Vercel's documented Root Directory behaviour; the next deployment was not observed |
| `fix-relay-preview-origin.md` | 2026-12-02 | Repair | The `Failed to fetch` that followed: the relay allowlist named only the dev server (5173) while the owner checklists serve the built app from `vite preview` (4173), the 403 with no CORS header, the shared `LOOPBACK_APP_ORIGINS` constant, the regression test, and the run of the real owner script that shows both origins accepted and a foreign origin still refused | Verified by unit test and curl against `scripts/run-relay.mjs` and against the restarted relay on 8787; no page was loaded from 4173 after the change |
| `phase-09-result.md` | 2026-11-20 | Phase result | What Step 9 added, the relay behaviour the tests record, the docs checker's findings and fixes, measured test counts split real, mock and static, and the remaining limits | Loopback and local only; no transaction, no owner-run binding, CI not run on GitHub |

## Owner-supplied files

| File | Status | What the owner must supply |
|---|---|---|
| `phase-04-owner-checklist.md` | BLANK | Browser detection, both chain IDs, account comparison, a fresh signing prompt and the exact results |
| `phase-06-owner-checklist.md` | BLANK | Diana deployment run in the documented order, including the lane check and the exact wallet text |
| `phase-06-owner-deploy.md` | BLANK | The panel's JSON block and the owner's deployment record |
| `phase-06-verify.md` | NOT RUN | The report written by `scripts/verify-deployment.mjs` after a real deployment |
| `phase-08-owner-checklist.md` | BLANK | Fresh borrower and lender seal accounts, two dry runs, two `--execute` registrations with transaction hashes, independent read-back and the card. Binding statement fields and the W signature, with the E countersignature marked NOT PRODUCED |
| `phase-10-owner-checklist.md` | BLANK | Two Chrome profiles, the order of clicks, the fields to record and four negative checks for the live negotiation run |
| `phase-11-owner-run.md` | BLANK | One live loan from propose to repay: the deployment file, the identity state, the request and offer ids, every transaction hash and receipt status, the exact wallet text, and the exported evidence block |
| `phase-14-owner-checklist.md` | BLANK | The two Chrome profiles, the deployment block, the order of clicks, what each role sees at each step of the live two-party run and what to record |
| `phase-14b-owner-checklist.md` | BLANK | A real browser at about 1440 px and 390 px on every route, one nav and one title per route, the connected visual state, the identity-mismatch banner after switching QoreX to Account 1, and the return to the live pill |
| `phase-09-owner-checklist.md` | BLANK, NOT PRODUCED | A real W/E binding statement produced with QoreX and an owner seal account, published through the relay client and verified on fetch. No owner-run tool exists yet, so the file records what the tool must do and what to capture |

A blank owner file is evidence of a missing step, not of a passing one.

## Reproduce the current local checks

```powershell
pnpm install --frozen-lockfile
pnpm verify-env
pnpm licence-check
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @loanshark/web build
pnpm --filter @loanshark/web check:bundle
```

The secret scan command is in `docs/evidence/phase-07-security.md`. The deployment verifier command is in `docs/evidence/phase-06-owner-checklist.md`; it needs owner-supplied addresses and has no transaction path.

## Where not to look for proof

- `docs/evidence/phase-06-verify-smoke.md` is a deliberate failure test. It must not be cited as a deployment result.
- A passing mock-provider test does not prove QoreX behaviour in a browser.
- A passing local Hardhat test does not prove Diana compatibility, gas cost or deployed bytecode.
- The reproducible manifest proves the build inputs produce the recorded hashes. It does not prove that those bytes were deployed; only the owner's verifier report and explorer check can show that.
