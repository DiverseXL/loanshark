# Changelog

No release has been made. The project is built one phase at a time and each entry below is a phase, not a version.

## Unreleased

### Step 14c: minimal simplification

Changed:

- The sidebar keeps two primary items, Home and Loans. Setup, Diagnostics, Readiness and Privacy details move into one collapsed Advanced group at the bottom with the line "For developers and reviewers."
- Requests is now a tab of the Loans page. `#/requests` still works and selects that tab.
- A disconnected wallet sees the single "Connect your wallet to get started" card on Home and Loans, and no KPI cards or empty-read wording.
- The status pill has four exact tones: neutral "Not connected", teal "Connected - Diana testnet", amber "Wrong network", and red only for "Wrong account selected in QoreX".
- `apps/web/src/dashboard/ReadErrorNotice.tsx`: a failed read shows "We could not read the network just now." with a Retry button and the raw reason inside a collapsed Technical details block, replacing the UNKNOWN and STALE prefixes on the dashboard pages.
- The permanent red DIANA TESTNET badge is removed from the diagnostics panels and both negotiation forms.
- Layout: the Readiness table scrolls inside its own card and the pages cannot widen the layout viewport at 390 px, so the sidebar and the footer keep their place. The shell uses `100dvh` so the footer is not hidden behind a mobile address bar.
- Deployment readiness: the built app can now load its runtime `deployment.json` (`connect-src` includes `'self'`), and `scripts/write-deployment-config.mjs` accepts the deploy panel's hex `chainIds.evm` and hex `blockNumber`. The owner's Diana deployment is verified read-only against the bytecode manifest (11 PASS in `docs/evidence/phase-14c-verify.md`), and the Readiness page shows the settlement contract, block 10877452, chain 9800 and the tUSD and fUSD allowlist entries.
- Eight headless Chrome captures in `docs/evidence/phase-14c-screens/` and the result file.

Not verified:

- The connected pill tones and the identity-mismatch banner were not observed in a browser; no transaction or signature was made. No live loan exists yet: with no wallet, discovery stays "not read yet". The owner visual check remains PENDING in `docs/evidence/phase-14b-owner-checklist.md`.

### Step 14b: dashboard visual revamp and shell fix

Added:

- One token set, the 40/34/18/15/13/12 type scale and the 4-to-48 spacing scale, with Instrument Serif 400 self-hosted from the pinned Fontsource package and used for page titles and KPI values (ADR-0022 addendum).
- `apps/web/src/shell/AppShell.tsx`: a 240px sidebar with the Major Mono wordmark and the wallet pinned at the bottom, a breadcrumb, a serif h1, the four-state status pill and a banner slot for the testnet notice and the account-mismatch explanation.
- `apps/web/src/dashboard/Overview.tsx`: four KPI cards (active loans, you owe, you have lent, wallet), the attention queue beside the setup steps (or next deadlines once setup is complete), the loans table and recent activity.
- `apps/web/src/dashboard/LoansPage.tsx`: All/Borrowing/Lending tabs, a Needs action/Active/Closed filter, a search field and the shared `LoanTable`.
- `apps/web/src/dashboard/RequestsPage.tsx`: each received and sent negotiation now carries its matching action; New request opens the existing form in a right-hand panel.
- The loan detail now renders inside the shell header (breadcrumb, `Loan with <counterparty>`, role badge) with the money and next action side by side. `LoanArea` no longer draws a sidebar, heading or list.
- Setup becomes a short guided checklist whose items link to the wallet, seal and public-record panels; its duplicate title and testnet strip are gone.
- Fourteen headless Chrome screenshots in `docs/evidence/phase-14b-screens/`, the owner checklist and the result file.
- The CSS budget moves from 48 KiB to 60 KiB after the new rules measured 53,979 bytes, recorded in ADR-0022.

Not verified:

- The screenshots show the disconnected state only; the connected visual check at 1440 px and 390 px, including the mismatch state, is PENDING in `docs/evidence/phase-14b-owner-checklist.md`. No transaction, signature or live chain write was made.

### Step 14: one shell, automatic loan discovery and the attention queue

Added:

- `docs/evidence/phase-14-audit.md` and `docs/adr/0022-unified-dashboard.md`: one shell, a Deal model, discovery without server state, no persistence, honest refresh, approximate time, per-token money and the privacy cost of reading the relay.
- `GET /v1/outbox/:walletAddress` and `GET /v1/health` in `apps/api`, with `RelayClient.getOutbox`.
- `packages/dashboard-model`: `deriveRole`, `chipFor`, `countdown`, `mergeDeals`, `attentionItems` and per-token `kpis`, all pure with a fixed clock, with 33 tests.
- `packages/loan-discovery`: `discoverLoans` (indexed `LoanProposed` logs from the recorded deployment block, downward range probe, chunked reads), `fetchActivity`, and `loadDeals`; 13 MOCK-RPC tests and 6 REAL in-process Hardhat tests.
- `apps/web/src/shell/AppShell.tsx`: one navy and teal shell with a sidebar, a menu button below 860px, a wallet block, a refresh with a last-updated time and a stale marker. Setup, Diagnostics and Readiness now stay inside it; the legacy top bar and the cream loan palette are removed.
- `apps/web/src/dashboard`: Overview (attention queue, per-token borrower and lender summaries, setup progress, activity and a loans table), Requests (received and sent negotiations with the existing forms) and Readiness (read-only).
- `deployment.json` gains `deploymentBlock`; the config writer records it from the settlement receipt.
- The privacy footprint gains a `read-relay` row; the deployment config test count and the docs counts are updated.
- The web entry budget moves from 600 KiB to 680 KiB, recorded in ADR-0022; the dashboard pages are async chunks.

Not verified:

- No transaction, no signature and no browser run. Discovery was tested on the in-process Hardhat network; the live display is PENDING in `docs/evidence/phase-14-owner-checklist.md`.
- The new negotiation-aware loan detail, the Loans page tabs and filters, and the offer and confirmation attention wiring are NOT BUILT. Evidence and measured counts are in `docs/evidence/phase-14-result.md`.

### Step 12b: plain-language privacy summary and the full-table route

Changed:

- The landing page's fourteen-row privacy table is replaced by three side-by-side cards (stacked on narrow screens) under "What's private, and what isn't", with the line that encryption protects what you write but does not hide that a loan happened. The copy is a typed constant in `apps/web/src/landing/privacy-summary.ts`, checked by a test for internal jargon and for the "we do not claim private transfers" sentence.
- The full generated table moves to its own `#/privacy` route, lazily loaded, with the shared wordmark, a back link, a visible technical-reference caption, a sticky header row and horizontal scrolling contained inside the table wrapper.
- Every landing section uses the product shell's navy and teal instead of the earlier paper and olive: no cream, paper or white panel remains, body copy is 16px or larger with capped line length, and the hero canvas paints the dark stage. Ten text/background pairs are asserted at WCAG AA or better by computing their contrast ratios in `apps/web/test/landing-theme.test.ts`.
- `apps/web/test/landing.test.tsx` gains the card and link checks and no longer looks for a table on `#/`; `apps/web/test/privacy-page.test.tsx` covers the new route; `scripts/check-web-bundle.mjs` scans the new chunk for external URLs.
- The acceptance matrix C32 row, the evidence index, limitation 61 and this changelog record the change. Evidence is `docs/evidence/phase-12b-result.md`.

Not verified:

- No browser run and no screenshot. The palette and contrast are asserted from the CSS, not observed. The owner checklist remains blank.

### Step 12a: landing and loans dashboard redesign

Changed:

- The `#/` hero now follows the owner-supplied Kite reference: paper stage, olive accent, centered pill navigation, `DIANA TESTNET` badge, large sans-serif `loanshark` headline, two pill actions, and a paper pool over the canvas.
- The animation uses upstream's light chat-hero configuration at the pinned commit: seven sharks, `theme: "light"`, `contain: true`, pointer flee and the automatic fish population. The vendored source is still unmodified.
- The rest of the landing page was rebuilt on the same paper and olive system: section heads with eyebrows and ledes, a two-column step grid, quieter status and deployment cards, a restyled privacy table, a six-question FAQ built on native `<details>`, and a closing CTA band.
- The loans route uses the supplied dark green dashboard reference: a fixed rail with Overview, Your loans, Setup and Diagnostics, a wallet card, a testnet notice, four overview stat cards, recent activity from this session's transactions, a Get started card, and restyled loan cards and action panels. Every figure is derived from the in-memory book and contract reads; nothing is mocked.
- The landing route renders full-width on paper through a scoped `data-route` shell class; the loans route renders full-width on the dark green shell. Setup and diagnostics keep the navy shell.
- The CSS budget moves from 20 KiB to 48 KiB. The measured built CSS is 33,252 bytes after this work, and `check-web-bundle.mjs` records the reason for the new cap.
- `docs/adr/0021-landing-page.md` amendment 6 and the addendum in `docs/evidence/phase-12-result.md` record the change.

Not verified:

- No browser run, screenshot or Lighthouse result. The visual checks for the landing and the dashboard remain owner-supplied and PENDING. The X video could not be read by the assistant, so the engine configuration was taken from the vendored project's light hero page.

### Step 12: the landing page

Added:

- `packages/ascii-sharks`: a byte-for-byte vendored copy of ascii-sharks at `fff1af0a4d1ba6315d02982bd904b83ca016a14e`, MIT, with `VENDORED.md` recording the commit, the file hashes and the single compiler-setting exception. No source line was changed.
- `packages/ascii-sharks/test/vendored.test.ts`: a static test that fails if the copy gains a network API, `eval`, `new Function`, storage, `innerHTML`, an external URL or a React import.
- `THIRD_PARTY_NOTICES.md`: the ascii-sharks MIT notice and both font copyright lines under OFL-1.1.
- Self-hosted Major Mono Display 400 and JetBrains Mono 400/600 from exact-pinned Fontsource packages, latin woff2 only, emitted as three files. OFL-1.1 joins the licence allowlist with its conditions.
- `apps/web/src/landing`: the hero (lazy engine, clear centre, pointer flee, four-shark cast, reduced-motion still frame, pause toggle), seven steps with private/public tags, the footprint table generated from `@loanshark/privacy-footprint`, the deployment-driven status block, the credits and the footer. ADR-0021.
- `apps/web/src/Wordmark.tsx`: the lower-case wordmark, Major Mono Display, linking home from every route.
- `apps/web/test/landing.test.tsx` (9 MOCK engine and MOCK fetch tests), `apps/web/test/landing-static.test.ts` (6 static tests) and CSP/URL/font checks in `scripts/check-web-bundle.mjs`.
- `docs/evidence/phase-12-result.md`, `phase-12-csp.md` and the blank OWNER-SUPPLIED `phase-12-owner-checklist.md`.

Changed:

- The `#/` route renders the landing instead of a placeholder; the app has a skip link and a `main` landmark, and the body uses JetBrains Mono.
- The production CSP is unchanged: `font-src 'self'` was already present from ADR-0012, recorded before and after in `docs/evidence/phase-12-csp.md`.
- The entry chunk is 579,441 bytes; the landing is a 9,789-byte async chunk and the engine a 34,900-byte async chunk. The budgets did not move.

Not built:

- No visual or Lighthouse result. The owner checklist is blank, and the page was not opened in a browser by the assistant.
- The repository footer link appears only when `VITE_REPO_URL` is set at build time; it is unset.

### Step 11: loan controller, money flows and the dashboard shell

Added:

- `packages/loan-controller`: a pure TypeScript controller behind an injected EIP-1193 provider. Typed actions for read, propose, exact approve, fund, claim, repay, withdraw, cancel, expire, refund and mark-default; the ADR-0009 account guard; the existing preflight; one send; a bounded receipt poll; and a contract read-back that must show the expected state. A rejection preserves the wallet's exact error and is never retried. ADR-0020.
- The C11 fund gate: the recomputed commitment must equal the loan id, the contract's `commitmentOf(terms)` must equal it too, and `termsOf` must match the signed terms field by field. A one-field change is refused and nothing is sent.
- `propose` requires two verified confirmations, and both `qor1` wallets must decode to the contract's parties (`parties_match_wallets`).
- `packages/contracts/test/loan-controller.test.ts`: 14 tests, 10 on the real in-process Hardhat network (full lifecycle, exact approvals, partial and final repayment, withdraw, and every negative gate) and 4 MOCK-provider fault cases (rejection, revert, timeout, RPC failure). `packages/loan-controller/test/unit.test.ts`: 9 pure tests.
- `apps/web`: hash routing (`#/`, `#/setup`, `#/loans`, `#/loans/:id`, `#/diagnostics`), a top bar with the testnet badge, account, chain and identity guard, a lazily loaded loan area, role detection from the wallet, status chips, a lifecycle stepper, a next-action card, a money panel with approximate countdowns, a transaction list, an evidence export, and UNKNOWN states when a data source fails. Plain CSS in the dark navy and teal palette.
- `apps/web/test/loan-area.test.tsx`: 11 MOCK controller and MOCK wallet tests. `apps/web/test/hygiene.test.ts` gains the narrowed transaction rule and the explorer deep-link rule.
- `scripts/write-deployment-config.mjs`: owner-run and read-only; checks chain 9800, runs the existing verifier, and writes `apps/web/public/deployment.json` with symbol and decimals read from the chain only if every check passes.
- `docs/evidence/phase-11-explorer-links.md`: the verified explorer routes and why no EVM deep link is constructed.
- `docs/evidence/phase-11-owner-run.md`: a blank OWNER-SUPPLIED template for the live loan.
- `FINDINGS.md`: ten findings with evidence paths.

Changed:

- `packages/preflight` and `packages/privacy-footprint` gain `expire` and `markDefault` coverage, so the P2 actions use the same read-only checks.
- `apps/web` is routed by hash instead of tabs; the borrower and lender negotiation screens now live inside the loan view.
- The seal panel is no longer numbered inside the diagnostics list, and each privacy toggle names the action it describes.
- The bundle budget applies to the entry chunk (579,604 bytes) with a 900 KiB total cap; the change and the measured sizes are in ADR-0020 decision 10.
- README, acceptance matrix, threat model, privacy footprint, evidence index and submission notes are updated for Step 11.

Not built:

- No deployment, no live transaction and no browser run. Every money button is disabled while `settlement` is null.
- The landing page is a placeholder; Step 12 fills it.

### Step 11a: the coin-60 account, the account guard and the coin-60 signature

Added:

- `packages/chain-client/src/bech32.ts`: `evmAddressOfBech32`, a pure decoder for the 20 bytes a `qor1` address carries, with `@scure/base` 2.4.0 pinned exactly. It refuses a non-canonical case, a wrong prefix, a bad checksum and a payload that is not 20 bytes. 7 tests.
- `apps/web/src/wallet/identity.ts`: the ADR-0009 account guard. States are `match`, `account-mismatch` (`ACCOUNT_MISMATCH`) and `unreadable`; the last two block. `QorexMessageSigner` and the deploy flow re-read the guard before signing or sending, and the signing button and panel 3 show it. 10 tests, plus 2 MOCK-provider deploy cases.
- `fixtures/onchain-account-qor1hklq.json` and `fixtures/qorex-signarbitrary-coin60.json`, each with a provenance sidecar: one read-only account GET and the owner's coin-60 signature, saved unedited.
- `packages/chain-client/test/verify-hybrid-message-coin60.test.ts`: the coin-60 response verifies against its on-chain ML-DSA-87 key with the post-quantum part required, and four tampering controls are refused. 6 tests.
- `docs/evidence/phase-11a-result.md`: the owner's four console observations verbatim as OWNER-SUPPLIED, the bech32 decode, the on-chain record, the verification output and the negative controls.

Changed:

- `docs/adr/0009-identity-binding.md` rewritten: the earlier key-derived address is refuted as an identity; the rule is now that the native account's bech32 payload equals the EVM account QoreX reports. QoreX reports one EVM account regardless of the active account, and refuses EVM sends from a coin-118 account.
- The derived `0xd0a1453c...` address is removed from `apps/web` as a comparison and as a fallback.
- ADR-0003 records the coin-60 response and what QoreSign's `eth_secp256k1` check does; the source lock gains claims 66 to 71 (address forms, one EVM account, the window popup, the owner's receipt).
- `docs/SUBMISSION.md` S6 names `qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn`; README limitation 14 is rewritten.

Not built:

- Nothing was signed or sent by this repository. The owner's transaction and receipt are recorded as OWNER-SUPPLIED and not independently verified.
- No money screen: Step 11 is not started.

### Step 10: the negotiation flow

Added:

- `packages/negotiation`: `loanshark.request.v1` and `loanshark.offer.v1` payloads, canonical JSON that forbids numbers, strict validation that rejects unknown fields and malformed decimals, exact human-to-base-unit conversion, and the off-chain state machine. 33 tests.
- `docs/adr/0019-negotiation-flow.md`: the payloads, encoding, validation, actors, counterparty resolution, confirmation wiring, deployment config and test-tooling assumption, written before the code.
- `apps/api`: `POST /v1/confirmations` and `GET /v1/confirmations/:loanId`, immutable and content-addressed, verifying nothing. `packages/relay-client` verifies every confirmation signature over the v2 message and refuses another loan, chain, contract, signer or role.
- `apps/web`: four areas (Setup, Borrower, Lender, Diagnostics). Setup publishes the card and W/E binding and shows registration status; Borrower previews, seals, signs and sends a request and accepts only an eligible offer; Lender opens verified requests, composes and sends an offer and confirms the agreement. Every action shows its privacy footprint. The existing panels remain under Diagnostics.
- `apps/web/public/deployment.json`: the deployment config; no address is hard-coded and `settlement` is null.
- `scripts/run-relay.mjs` and `pnpm relay`: the owner-run loopback relay starter.
- Tests: the full two-party simulation with the real relay, seal keys, QoreSeal and verifiers (MOCK account client, TEST ONLY wallet signer) and jsdom component tests for the three screens.
- `docs/evidence/phase-10-owner-checklist.md`: blank and OWNER-SUPPLIED.

Changed:

- `.gitattributes` pins text to LF and keeps fixtures byte-exact; `pnpm format:check` passes on this Windows checkout.
- `connect-src` adds exactly `http://127.0.0.1:8787` and `http://localhost:8787`, asserted by the static test.
- `relay-client` computes content addresses with `@noble/hashes` so the Node server is not pulled into the browser bundle.
- The vitest timeout is 60 seconds for the PBKDF2 vault cases under parallel load; no assertion changed.

Not built:

- No money screen: propose, approve, fund, claim, repay, withdraw, cancel and refund are not implemented.
- No live two-party run: no real wallet signature, no owner evidence.
- No draft persistence: reloading loses the negotiation state.

### Step 9b: provider record, domain-separated commitment, evaluator, preflight

Added:

- `docs/adr/0018-confidential-computing-providers.md`: every named confidential-compute provider classified NO-GO or LAB ONLY against repository facts, with the read-only checks recorded, the gates a future provider must pass, the QoreSeal-on-npm mismatch and a provider-neutral interface as a documented boundary only. No provider code or dependency.
- Domain separation: `loanId` is `keccak256(abi.encode(block.chainid, address(this), terms))`; `commitmentOf` in `packages/agreement` takes `{ chainId, verifyingContract }`; the confirmation message is `loanshark/v2/agreement` with the chain id and verifying contract bound in. Vectors regenerated once (chain 9800, TEST ONLY address) and refrozen; old and new file hashes recorded.
- `LocalOfferEvaluator` in `packages/agreement`: pure, deterministic, twelve named checks with expected and actual values and a plain-language reason; malformed input fails closed. Documented as the only backend.
- `packages/preflight`: read-only checks and an `eth_call` simulation for propose, approve, fund, claim, repay, withdraw, cancel and refund, with pass/fail/unknown per check and a fail-closed result. Tested against the real contracts in Hardhat and with a MOCK failing RPC.
- `packages/privacy-footprint` and `docs/PRIVACY_FOOTPRINT.md`: twelve user actions and every contract field classified, with a drift test that reads the committed ABI.
- `scripts/preflight-smoke.mjs`: two read-only Diana calls, method-allowlisted, never a transaction.
- `scripts/gen-agreement-vectors.mjs`: guarded regenerator for the frozen vectors.

Changed:

- `LoanSettlement.commitmentOf` is a `view` function; the manifest was rebuilt from two clean compiles and the new bytecode hashes recorded.
- `RelayClient.getCard` returns a `card-invalid` refusal when the registry read throws, instead of propagating the error.
- New named contract invariants: per-token accounting, repayment bounds, the Repaid equivalence, single disbursement and the only exits.

Not done:

- No transaction was sent and nothing was signed live. The Diana smoke run made two read-only calls.
- The privacy footprint is not rendered in the app; recorded as a Step 10 follow-up.
- Recipient cards have no expiry field, so the brief's "expired card" case cannot be tested; the mismatch is recorded.

### Step 9: relay server, encrypted local vault, binding flow

Added:

- `apps/api`: a loopback ciphertext relay on `node:http` with no runtime dependencies. Content-addressed immutable envelopes, public recipient cards and binding statements, an append-only JSON-lines store with atomic writes, strict schema validation, a 64 KiB body limit, a per-IP rate limit, `Host` and `Origin` allowlists, a required write header, fixed security headers, secret-named-field rejection and method/path/status-only logging. It does not verify signatures. 12 tests.
- `packages/relay-client`: a typed client that verifies every fetched object before returning it as trusted: content address, AAD party fields and the sender's on-chain ML-DSA-87 key for envelopes; the on-chain KEM key hash for cards; both on-chain keys and the expiry window for binding statements. A failed verification is a typed refusal, never data. 5 tests.
- `packages/relay-client/src/binding-flow.ts`: producer and verifier for the ADR-0014 statement around the existing signers. 3 tests, MOCK relay and MOCK account clients.
- `apps/web/src/vault`: an encrypted local record for a seal account (PBKDF2-HMAC-SHA256 plus AES-256-GCM, random salt and nonce per write, explicit save, auto-lock and forget), wired into panel 6. 6 tests.
- ADR-0015 (AAD party identity is W), ADR-0016 (encrypted local vault), ADR-0017 (relay server), threat rows T33 to T37, matrix rows C15 to C17 and H5.
- `scripts/check-docs.mjs`, `scripts/test-counts.mjs` and `scripts/run-contract-tests.mjs`: the docs checker fails on a missing path reference, an evidence file missing from the index and a test count that disagrees with the runners; `pnpm docs:check` and a CI step run it.

Changed:

- `scripts/onboard-seal-account.mjs --execute` refuses a phrase that is public in this repository's tests or in common test tooling, with four new tests.
- The docs checker's first run found and this change fixed: a reference to a `phase-07-result.md` that was never written, three evidence files missing from the index, a stale test count for the onboarding script, and counts stated without a resolvable test path.

Not done:

- No transaction was sent and nothing was signed live. The relay was only reached over loopback from the tests.
- The binding flow has no owner-run tool, so C17 is PENDING and `docs/evidence/phase-09-owner-checklist.md` is blank.
- There are no request or offer screens, no inbox UI and no app wiring for the relay.

### Step 8: seal account and W/E binding

Added:

- `packages/seal-account`: a browser-safe, mnemonic-derived seal account E with ML-DSA-87, ML-KEM-1024 and X25519 keys, redacted public data, the official signed recipient card, hybrid message signing, seal-to-self and the ADR-0014 W/E binding statement. 52 tests, including five frozen test vectors and the frozen binding text.
- `scripts/onboard-seal-account.mjs`: owner-run onboarding for E. Defaults to a read-only dry run; `--execute` registers a missing ML-DSA-87 key with a `classicalOnly` signature and a missing ML-KEM key with a hybrid signature, then reads both back. Refuses any chain other than `qorechain-diana`, any REST endpoint other than `https://api-testnet.qore.host`, and needs an exact typed `REGISTER <address>` confirmation. 13 tests.
- Panel 6 in `apps/web`: generates an E identity in memory, shows the 24-word phrase once, clears it on confirmation, signs the recipient card and can forget the identity. No network, storage, log or transaction call.
- `scripts/check-web-bundle.mjs` and `pnpm --filter @loanshark/web check:bundle`: project size, remote-asset and CSP budgets.
- ADR-0014 (two-account identity), rewritten ADR-0004 and ADR-0005, threat rows T29 to T32, source-lock claims 57 to 65, and evidence files `phase-08-source-check.md`, `phase-08-onboarding-dry-run.md`, `phase-08-browser-panel.md`, `phase-08-owner-checklist.md` and `phase-08-result.md`.

Changed:

- ML-KEM registration is UNBLOCKED in source (M0-6): fund E, register ML-DSA-87 with QoreSign `register-and-send`, then register ML-KEM with QoreSeal. It is not proven live.
- E countersigns statements with QoreSign `signMessage`, not `signHybrid`: source-lock claim 63 records that `signHybrid` signs transaction bytes. The shape still verifies with `verifyHybridMessage`.
- Binding text is fixed at seven lines; every field is validated so no newline can shift the layout. The default lifetime is 30 days and the maximum is 90 (project choices).
- README milestone and limitation sections, the acceptance matrix (C13/C14 PENDING, status `UNBLOCKED`) and the evidence index.

Not done:

- No seal account was created and no key was registered by this repository. `--execute` was not run. The dry run used the public all-zero test phrase and sent nothing.
- No owner-run command produces or verifies a binding statement, so C14 is PENDING. Frozen AAD and agreement encodings are unchanged; W-versus-E envelope addresses remain a Step 9 item.
- The browser panel was built and checked statically, not driven in a browser.
- No phrase is persisted; reloading the page loses the identity. Test-only phrase generation is not suitable for an owner account.

### Step 6b: deployment readiness for Diana

Added:

- ADR-0013 is Accepted: Option A, allowlist `TestUSD` and the fest fUSD at `0x97143B771D34ddb9130b807b135Ae675A5a963CA`.
- `LoanSettlement` now takes two constructor addresses (`testUsd_`, `fusd_`) in that order, rejects zero or duplicate addresses, keeps the allowlist immutable, and has no admin or upgrade path.
- `MockFusdProfile`: a test-only 6-decimal mock with the recorded fUSD metadata profile, named `Mock Fest USD` (`mFUSD`) so it cannot be mistaken for the real token.
- Five local Hardhat tests: exact allowlist and order, zero/duplicate constructor rejection, a full lifecycle in `TestUSD`, a full lifecycle in the mock fUSD profile, and rejection of a token outside the allowlist. Hardhat total: 38 tests.
- `scripts/build-manifest.mjs` and `docs/deployments/manifest.json`: ABI, creation and runtime bytecode SHA-256, compiler settings, constructor shape and source commit. Two builds produced the same manifest SHA-256.
- `apps/web` deploy panel behind a visible testnet warning: chain guard first, `eth_estimateGas` shown, one click-triggered send per step, receipt polling with visible pending, confirmed, reverted and timeout states, exact raw errors and a copyable evidence JSON block. No key input and no storage.
- `scripts/verify-deployment.mjs`: read-only `eth_chainId`, `eth_getCode` and `eth_call` checks for bytecode hashes, `allowedTokens()`, `MINIMUM_CLAIM_WINDOW`, TestUSD metadata and owner balances. It reports a metadata-only mismatch explicitly and never sends a transaction.
- `docs/evidence/phase-06-owner-checklist.md`, a blank `phase-06-owner-deploy.md`, a placeholder `phase-06-verify.md`, and `phase-06-result.md` with measured counts and hashes.
- Threat-model rows T20 to T25 and acceptance-matrix C12 (PENDING).

Changed:

- `apps/web` tests: 50 total, including 12 MOCK-provider deploy tests. The hygiene test now allows `eth_sendTransaction` only in the deploy module and only from the click handler, and keeps raw transactions, broadcasts, key-management messages and signing methods forbidden elsewhere.
- README milestone M4, known limitations, repository structure and source-lock deployment references (explorer and faucet, docs only).
- ADR-0011 records the reproducible manifest and verifier.

Not done:

- No deployment. No transaction was sent or signed by the assistant. C12 stays PENDING until the owner supplies the checklist, the JSON block and the verifier report.

### Step 6a: rules recorded, repository prepared for publication, submission documents

Added:

- Source-lock claims 45 to 56, fetched from `https://build.qorechain.io/rules`, `/start` and `/prizes` on 2026-11-17, with the differences from the earlier owner summary recorded in the mismatches section.
- `docs/SUBMISSION.md`: every submission requirement mapped to its artefact, owner action or evidence, all PENDING, with the 2 December 2026 23:59 UTC deadline and the 1 December internal freeze.
- `docs/adr/0013-settlement-token.md`: Options A (TestUSD and fUSD) and B (TestUSD only), Proposed, no contract change.
- `scripts/token-selector-scan.mjs` and `docs/evidence/phase-05-token-scan.md`: fifteen selectors computed with viem 2.57.11 and searched in the saved runtime code of the three fest tokens. None was found. The limits of the heuristic are stated.
- `AI_USAGE.md` and `docs/DEMO_SCRIPT.md`, with the storyboard marked real, mocked or blocked.
- A README Credits section naming the two QoreChain kits and every external library with its licence.

Changed:

- ADR-0001 is Accepted, with the fetched licence rule as evidence. M0-5 is DONE; M0-4 and M0-7 are qualified; the README carries the deadline, the freeze and a limitation for the blocked registered-recipient-key requirement.
- `LICENSE` is the canonical Apache-2.0 text. The previous copy had replaced the appendix placeholder with a copyright line naming the QoreChain Association, which is not the copyright holder.
- Absolute repository paths in two evidence files were replaced with `<repo root>`, with a redaction note added. History was not rewritten.

Known publication findings, not fixed:

- All commits are authored by `DiverseXL <samuelakinjo59@gmail.com>`, and 30 carry a `Generated with Codebuff` footer with an emoji. Both become public on push; changing them needs a history rewrite, which the owner has not authorised.

### Phase 4: browser app foundation and QoreX read/sign-message layer

Added:

- `apps/web`: Vite 7.3.8, React 19.3.1 and strict TypeScript 5.9.3, client-side only and pinned exactly. No SSR, no analytics, no remote fonts and no third-party script. A CSP meta tag allows `script-src 'self'` and limits `connect-src` to `api-testnet.qore.host` and `evm-testnet.qore.host`.
- `apps/web/src/wallet`: EIP-6963 and `window.qorex.native` detection, a two-lane chain guard (`0x2648` and `qorechain-diana`), `connectNative` returning the bech32 address, and `QorexMessageSigner` implementing the existing `MessageSigner` with one promise queue, an explicit authorisation callback and no retry.
- `apps/web/src/wallet/signing.ts`: local verification with `verifyHybridMessage` (post-quantum part required, on-chain key) plus the four negative controls. Success is shown only when the positive check passes and all four controls are refused.
- Six diagnostics panels, each with a raw JSON toggle: detection, chain guard, accounts with the ADR-0009 comparison, a read-only account-record fetch that reports CORS, the fixed-message signing flow, and the README privacy claims table copied verbatim.
- 37 `apps/web` tests: 5 use the saved real QoreX signature and on-chain key (no network), 17 use MOCK providers, 3 use synthetic verifier results and 12 are static source, CSP or README scans. No test opens a socket.
- ADR-0012 (client-only, thin wrapper, exact pins, CSP, guard, queue, no storage), source-lock claims 36 to 44 refreshed and the adapter HEAD re-resolved, `docs/evidence/phase-04-result.md`, and a blank `docs/evidence/phase-04-owner-checklist.md`.

Changed:

- Root `pnpm test` builds `packages/chain-client` and `packages/qoreseal-adapter` before Vitest so `apps/web` resolves their declared entry points. Root typecheck and build now include `apps/web`; Biome includes `.tsx` so the React source is formatted and linted.
- Threat model T8 and T14, acceptance matrix C8 and C10 (test references added, both stay PENDING), README milestone M5 (partial) and limitations 21 to 24.

Known in this phase:

- No owner-run browser result exists. Detection, chain reading, accounts, CORS and a fresh signing prompt are unobserved; the owner checklist is blank.
- No deployment, no transaction, no EVM window and no `signAndBroadcast`. The only signing request is `LOANSHARK test message, no funds`.
- The native chain ID is inferred from `enable`, not read, and the REST host's CORS policy is unknown.

### Phase 3b: settlement review follow-up

Added:

- Minimum claim window: `claimDeadline` must be at least `fundingDeadline + 3600` seconds, with the public constant `MINIMUM_CLAIM_WINDOW` and custom error `ClaimWindowTooShort`. Owner confirmed N = 3600 in chat; ADR-0008 decision 9.
- Ten review tests in `packages/contracts/test/review.test.ts`: expire on Funded, re-proposal after cancel and expire, the 3599/3600 claim-window boundary, claim after refund, defaulted non-borrower repayment, the partial-repayment/default/two-withdrawal sequence, direct-token donations, and reentry through `withdraw` and `claim`.
- The reentrant mock token can now target `repay`, `withdraw` or `claim`; the existing repay test is unchanged.
- C11 (UI commitment check before fund) as PENDING, plus threat-model rows T15 to T19 and README limitations 16 to 20.
- Read-only Diana compatibility evidence: creation estimates for `osaka`, `cancun`, `shanghai` and `paris`, three block-time samples, and raw JSON in `docs/evidence/phase-03b-*`.

Changed:

- `proposeLoan` checks for an existing loan id before deadline validation, so re-proposing the same terms reports `LoanExists` after cancel or expire.
- Hardhat now sets `evmVersion: "osaka"` explicitly, the highest target whose creation simulations succeeded. ADR-0011 records the table and the assumption that a successful estimate is not a runtime-safety proof.
- Contract tests: 33 passing (was 23). Vitest remains 83 passing with 1 skipped.

### Phase 3: agreement commitment and local settlement contracts

Added:

- `packages/agreement`: the ten-field `Terms` type, `commitmentOf` using viem 2.57.11 `abi.encode` and keccak, a canonical versioned agreement text with its SHA-256, and the offline confirmation message signed and verified through the existing hybrid verifier. No QoreX signer is built.
- Five frozen agreement vectors in `fixtures/agreement-vectors.json`, produced once and recomputed by both the TypeScript and Solidity tests.
- `packages/contracts`: Hardhat 3.22.0 with pinned viem, node-test-runner and network-helpers plugins, OpenZeppelin 5.6.1, Solidity 0.8.34 and optimizer 200. No HTTP network is configured.
- `TestUSD` (LOANSHARK Test USD, tUSD, 6 decimals, owner-only mint) and `LoanSettlement` with the ADR-0008 states, immutable token allowlist, pull payments, custom errors, SafeERC20, ReentrancyGuard and exact balance-delta checks on every transfer.
- 23 contract tests: full lifecycle and exact balances, wrong callers, ordering, 6 and 18 decimals, deadline boundaries, default, four adversarial mock tokens plus an unlisted token, a seeded 200-run invariant sequence, and the cross-implementation commitment comparison.
- ADR-0008 (loan model), ADR-0009 (identity binding assumption), ADR-0010 (agreement hashing) and ADR-0011 (contract toolchain); Phase 3 evidence and raw gas statistics.

Changed:

- The root `pnpm test` now runs both Vitest and the Hardhat suite; Vitest excludes `packages/contracts`.
- Acceptance matrix: C5, C6 and C7 DONE as local Hardhat results, not deployed; T9 to T11 have test references. README milestones M3 and M4, limitations, structure and source-lock claims 31 to 33.

Known in this phase:

- No contract is deployed. The identity link between the qor1 account and the derived 0x address is unconfirmed (ADR-0009).
- The ADR-0008 decisions are still marked for owner confirmation.
- CI has still not run on GitHub because no remote is configured.

### Phase 2: M1 offline cryptographic slice

Added:

- `packages/qoreseal-adapter`, a typed offline wrapper around `@qorechain/qoreseal` 0.1.0. It exposes sealing to one recipient in explicit mlkem mode, opening with typed failures, and no network helpers.
- `@qorechain/qoreseal` 0.1.0 pinned exactly, with the official `vectors/qoreseal-v1.json` copied unedited to `fixtures/qoreseal-vectors-v1.json`; its 20 cases pass in this repository.
- `src/aad.ts` and ADR-0007: an eight-field, length-prefixed canonical AAD encoding, frozen in `fixtures/aad-vectors.json`.
- `src/envelope.ts`: `SignedEnvelope`, `MessageSigner`, a domain-tagged SHA-256 message, `signEnvelope` and `verifySignedEnvelope` on top of `verifyHybridMessage` with the post-quantum part required.
- `src/testing.ts` as a separate TEST-ONLY entry point: throwaway identity generation, a QoreSign-backed signer, a classical-only signer and a mocked account client.
- 55 tests covering C1 to C3 and T3, T5 to T7, plus hygiene: no network imports, no console output, no secret keys in results. Signing uses throwaway keys and the account/registry clients are mocked and labelled.
- `docs/open-questions-for-qorechain.md` and `docs/evidence/phase-02-result.md`.

Changed:

- Source lock claims 22 to 30 and a corrected claim 13: the TypeScript package is on npm, and its API surface, vectors, modes, card helpers and injected fetch are recorded.
- Acceptance matrix: C1 to C3 and T3, T5 to T7 DONE with offline, throwaway-key evidence. README milestone M1 and limitations; threat-model test references; ADRs 0003 to 0005 and 0007.

Known in this phase:

- The on-chain KEM key registration path is still BLOCKED, so hybrid mode is not exposed by the adapter and no real account can use the offline slice yet.
- The real QoreX signer is deferred; tests use QoreSign with throwaway keys and a mock account client.
- CI has still not run on GitHub because no remote is configured.

### Phase 1: workspace, verification groundwork, read-only chain checks

Added:

- pnpm workspace pinned to node 26.13.0, pnpm 12.21.0, TypeScript 5.9.3, Biome 2.6.8 and Vitest 5.1.0, with `scripts/verify-env.mjs` failing on any toolchain mismatch.
- `packages/chain-client` with strict TypeScript settings and a smoke test.
- `@qorechain/qoresign` 0.2.0 as the official verifier, recorded with its exact `verifyMessage` signature and the bytes it checks (source lock claims 17 to 19).
- Raw fixtures: the PQC account record for `qor1385...xxsr`, and the JSON-RPC responses for `eth_chainId`, `eth_blockNumber`, `eth_getCode` and the ERC-20 metadata calls on three test addresses.
- `.github/workflows/ci.yml`: frozen install, format check, lint, typecheck, tests, and a gitleaks 8.30.1 scan verified by SHA-256.
- ADR-0006 recording the tooling choices as assumptions, and `docs/evidence/phase-01-result.md`.
- `fixtures/qorex-signarbitrary.json`, the real QoreX `signArbitrary` response, with a sidecar recording its provenance and SHA-256, plus `.gitattributes` so fixture bytes survive a checkout.
- `packages/chain-client/src/spike/verify-qorex-signature.ts`, a labelled spike that verifies that response against the on-chain ML-DSA-87 key and runs four tampering controls.
- `packages/chain-client/src/verify-hybrid-message.ts`: `verifyHybridMessage` always requires the post-quantum part, reads keys only from an injected account client, and returns a discriminated result with a typed failure reason. Unit tests use a mocked client; one live test runs only when `LIVE_CHAIN=1`.

Changed:

- README status, milestone row, known limitations and repository structure.
- `docs/research/source-lock.md`: EVM chain ID and JSON-RPC endpoint confirmed at runtime; the three `erc20:` denominations identified by contract metadata.
- `docs/ACCEPTANCE_MATRIX.md`: M0-7 and M0-3 DONE, M0-4 IN PROGRESS.
- ADR-0003: the open question it recorded (does a real response verify unchanged) is answered.

Resolved within the phase:

- M0-3 was blocked at first because the raw QoreX `signArbitrary` response had not been supplied; no signature was reconstructed in its place. The response was supplied later in the same phase, verified on the first attempt with no input adjusted, and the four tampering controls were refused. Recorded in `docs/evidence/phase-01-result.md`.

### Phase 0: protocol reconnaissance

Added:

- Architecture, threat model, acceptance matrix, ADRs 0001 to 0005, source lock and Phase 0 evidence.
- Apache-2.0 licence (provisional, ADR-0001) and the operating contract in `CLAUDE.md`.
