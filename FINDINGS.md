# Findings

Only findings with evidence in this repository are listed. Each entry says what
was expected, what was found, where the evidence is, and what this project did
about it. Nothing here is a benchmark, a security audit or a claim about a
network beyond the recorded observation.

## 1. QoreX refuses ML-KEM registration from a web page

- Expected: a dApp could ask QoreX to register the account's ML-KEM-1024 key and
  then seal to that account.
- Found: the wallet-adapter source refuses the key-management message from
  dApps, and the owner's console record shows no registration path. The published
  adapter only consumes a narrower surface than `window.qorex.native` exposes.
- Evidence: `docs/research/source-lock.md` claims 10, 38 and 57 to 65;
  `docs/adr/0004-key-binding-and-mode.md`; `docs/evidence/phase-08-source-check.md`.
- What we did: added an app-held seal account E per person
  (`packages/seal-account`), derived from its own phrase, with an owner-run
  registration script. The adapter still runs in explicit mlkem mode. No key was
  registered by this repository.

## 2. `signArbitrary` returns classical-only fields beside the post-quantum part

- Expected: one hybrid signature object with a public key usable for
  verification.
- Found: the response has a `classical` section and a `pq` section. The `pq`
  part carries no public key. Verification must read the ML-DSA-87 key from the
  chain, not from the signed response.
- Evidence: `fixtures/qorex-signarbitrary.json` and its sidecar;
  `docs/evidence/phase-00-result.md`; `docs/evidence/phase-01-result.md`;
  `packages/chain-client/src/verify-hybrid-message.ts`.
- What we did: verification requires the post-quantum part and fetches the key
  from `/qorechain/pqc/v1/account/{address}`. A key taken from the response is
  never trusted.

## 3. The first QoreX transaction registers the ML-DSA key

- Expected: key registration would need a dedicated message.
- Found: the account record reports `possession_proven: true` and an ML-DSA-87
  key after the owner's first QoreX transaction. The account's
  `created_at_height` is consistent with that transaction's block.
- Evidence: `docs/evidence/phase-00-result.md` (M0-2); claim 68 and claim 71 in
  `docs/research/source-lock.md`; `fixtures/onchain-account-qor1hklq.json`.
- What we did: the seal-account path still registers explicitly, because an
  app-held account E has no QoreX transaction to piggyback on.

## 4. A coin-118 account cannot send on the EVM lane; QoreX reports one EVM account

- Expected: the active native account's EVM address would follow the active
  account.
- Found: QoreX reports the same EVM account
  (`0xBDbE07400e9E07B4E0BBf795bC7ecd4E6028882c`) whichever native account is
  active, and refuses `eth_sendTransaction` from the coin-118 account with error
  4100. The coin-60 account `qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn` carries
  those same 20 bytes.
- Evidence: `docs/evidence/phase-11a-result.md`, observations (1) and (2);
  claims 67 and 68 in `docs/research/source-lock.md`.
- What we did: the app decodes the native account's bech32 payload and compares
  it with `eth_accounts[0]`. A mismatch is `ACCOUNT_MISMATCH` and blocks every
  signing and sending path (`apps/web/src/wallet/identity.ts`,
  `packages/loan-controller/src/guard.ts`).

## 5. The coin-60 signature uses `eth_secp256k1` and a keccak digest

- Expected: the classical half of the hybrid signature would use the same key
  type as the coin-118 account.
- Found: the coin-60 response reports `classical.keyType` `eth_secp256k1`;
  QoreSign 0.2.0 derives that form and uses KECCAK-256 for its digest. The saved
  response verifies against the on-chain ML-DSA-87 key with the post-quantum
  part required, and four tampering controls are refused.
- Evidence: `docs/evidence/phase-11a-result.md`; claim 66 and claim 69 in
  `docs/research/source-lock.md`;
  `packages/chain-client/test/verify-hybrid-message-coin60.test.ts`.
- What we did: the verifier accepts both classical key types but requires the
  key type to match the derived address. A classical-only object is refused.

## 6. The three `erc20:` balances were fest faucet tokens

- Expected: an unknown balance could be a stablecoin.
- Found: the contracts report `Fest USD` (`fUSD`, 6 decimals), `Fest ETH`
  (`fETH`, 18) and `Fest BTC` (`fBTC`, 8), and the organiser's start page names
  them as fest faucet tokens. Their issuer, backing and admin control are not
  established.
- Evidence: `docs/evidence/phase-01-result.md`;
  `docs/evidence/phase-05-token-scan.md`; claims 21 and 53 in
  `docs/research/source-lock.md`; limitation 5 in `README.md`.
- What we did: no token is called a stablecoin. The settlement allowlist is
  `TestUSD` (self-deployed, labelled) plus fest fUSD, and the README says fUSD's
  behaviour is not verified.

## 7. The research briefs disagreed with the registry about the QoreSeal TypeScript package

- Expected: a consistent answer on whether a TypeScript package is published.
- Found: an early brief and the QoreSeal README said the package was not on npm
  and had to be built from `packages/ts`. The npm registry has
  `@qorechain/qoreseal` 0.1.0, Apache-2.0, and its published vectors reproduce
  here (20 of 20).
- Evidence: claim 13 (marked SUPERSEDED) and claims 22 and 23 in
  `docs/research/source-lock.md`; `docs/evidence/phase-02-result.md`.
- What we did: pinned the npm release exactly and reproduced its vectors. The
  superseded claim is kept rather than deleted.

## 8. The official recipient card has no expiry field

- Expected: a recipient card would expire, so a stale card could be refused.
- Found: the card carries `issuedAt` and no expiry field, and verification checks
  the signature and the KEM key hash, not time.
- Evidence: `packages/qoreseal-adapter/test/cards.test.ts` (card fields and the
  wrong-KEM-key refusal); `docs/evidence/phase-08-source-check.md` (card
  functions read from `packages/ts/src/card.ts` at
  `bbd4dbbe8b987639be4f0b12084000e7da2272f4`); claim 12 in
  `docs/research/source-lock.md`.
- What we did: the app re-reads the registered KEM key when it seals and does
  not treat a cached card as permanent. It does not claim an expiry the card does
  not have.

## 9. The dual-suite Vitest symlink problem

- Expected: `pnpm test` would run each workspace package's tests once.
- Found: `pnpm` links workspace packages into every dependent's `node_modules`, so
  Vitest's default include matched the same test files twice under each symlinked
  package. The contract suite uses a different runner, so a second problem was
  keeping the two counts comparable.
- Evidence: the `exclude: ["**/node_modules/**", "**/dist/**",
  "packages/contracts/**"]` rule and its comment in `vitest.config.ts`;
  `scripts/run-contract-tests.mjs` and `scripts/test-counts.mjs`, which read each
  runner's own summary line.
- What we did: excluded `node_modules` and the Hardhat package from Vitest, and
  recorded contract counts from the Hardhat summary instead of inferring them.

## 10. CRLF broke the format check

- Expected: a Windows checkout would pass `pnpm format:check`.
- Found: with `core.autocrlf=true`, committed LF content was checked out as CRLF
  and Biome reported files as unformatted even though the index was LF.
- Evidence: Task 0 of `docs/evidence/phase-10-result.md`; `.gitattributes`
  (`* text=auto eol=lf`, `fixtures/** -text`).
- What we did: set the repository line-ending policy, re-checked out the working
  tree, and kept fixture bytes exempt so recorded hashes survive a checkout.

## Not findings

These are recorded as limitations rather than findings because the repository
has no evidence that resolves them: the Diana block-time semantics, the REST
host's CORS policy, fUSD's administrative behaviour, and any claim about a
deployed contract. See `README.md` Known limitations and
`docs/ACCEPTANCE_MATRIX.md`.
