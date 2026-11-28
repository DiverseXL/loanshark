# Step 11 result: loan controller, money flows and the dashboard shell

Recorded 2026-11-28. This phase sent no transaction, signed nothing live and read
no recovery material. No real mnemonic or private key was read, printed, read
from disk or stored. Every chain run below is the in-process Hardhat network;
every component test uses a MOCK controller and a MOCK wallet reading. The live
loan on Diana is OWNER-SUPPLIED and PENDING
(`docs/evidence/phase-11-owner-run.md`).

## Precondition

Steps 11 Task 0 (the five lint errors), Task 1 (ADR-0020) and Task 2 (the
`parties_match_wallets` check) were already committed at `225046a`, and the
working tree was clean. This run resumed at Task 3.

## What was built

- `packages/loan-controller`: pure TypeScript, no React and no browser global.
  The provider, native account, confirmation verifier, clock and receipt poll are
  injected. Actions: `readLoan`, `propose`, `approveExact`, `fund`, `claim`,
  `repay`, `withdraw`, `cancel`, `expire`, `refund`, `markDefault`. Each send
  runs the account guard, the action gate, the existing preflight, exactly one
  `eth_sendTransaction`, a bounded receipt poll, then a contract read that must
  show the expected state. A rejection preserves the wallet's exact error and is
  never retried. One transaction in flight.
- The C11 fund gate: the recomputed commitment, the contract's
  `commitmentOf(terms)` and `termsOf(loanId)` field by field must all agree with
  the signed terms and the loan id.
- `packages/preflight` and `packages/privacy-footprint` gained `expire` and
  `markDefault`, so the P2 actions use the same read-only checks and the same
  field classification.
- `apps/web`: hash routing, the top bar, a lazily loaded loan area, role detection
  from the wallet, status chips, a lifecycle stepper, a next-action card, a money
  panel with approximate countdowns, a transaction list, an evidence export and
  UNKNOWN states. Plain CSS. The seal panel is no longer numbered inside the
  diagnostics list, and each privacy toggle names its action.
- `scripts/write-deployment-config.mjs`: owner-run and read-only; requires EVM
  chain 9800, runs the existing verifier, and writes the web config only when
  every check passes.
- `docs/evidence/phase-11-explorer-links.md`: the explorer routes verified
  read-only, and why no EVM deep link is constructed.
- `docs/evidence/phase-11-owner-run.md`: a blank OWNER-SUPPLIED template.
- `FINDINGS.md` at the repository root with ten evidenced findings.

## Measured results

Commands run on Windows, Node 26.13.0, pnpm 12.21.0.

| Check | Result |
|---|---|
| `pnpm test` | vitest 398 passed, 1 skipped (the `LIVE_CHAIN=1` test), 132 files; Hardhat 66 passing; exit 0 |
| `pnpm test-counts` | vitest 398 passed (1 skipped), hardhat 66 passing |
| `pnpm lint` | exit 0 |
| `pnpm typecheck` | exit 0 |
| `pnpm format:check` | exit 0 |
| `pnpm docs:check` | exit 0: "all documented paths exist, every evidence file is listed, every count matches" |
| `pnpm --filter @loanshark/web build` | entry 579,604 bytes; loan-area chunk 96,019 bytes; all JS 675,623 bytes; CSS 5,611 bytes; html 1,267 bytes |
| `pnpm --filter @loanshark/web check:bundle` | passed: entry under the 600 KiB budget, all JS under the 900 KiB total cap |

### Split by what the test actually exercises

| Kind | Count | Where |
|---|---|---|
| REAL in-process Hardhat network, real contracts, real TestUSD | 10 | `packages/contracts/test/loan-controller.test.ts` (full lifecycle, exact approvals, partial and final repayment, withdraw, and the gates: one-field terms change, party mismatch, one confirmation, wrong party, `ACCOUNT_MISMATCH`, wrong chain, unlimited approval, double click) |
| MOCK provider wrapper around that same network | 4 | the same file, named MOCK: rejection preserved and not retried, reverted receipt, receipt timeout, RPC failure |
| REAL pure functions | 9 | `packages/loan-controller/test/unit.test.ts` (guard, terms diff, fail-closed read) |
| MOCK controller and MOCK wallet in jsdom | 11 | `apps/web/test/loan-area.test.tsx` (roles, statuses, disabled reasons, UNKNOWN) |
| Static scans | 3 new | `apps/web/test/hygiene.test.ts` (transaction rule, no deep link; total file 19) |

The controller test file contains 14 tests. The Hardhat suite total moved from
53 to 66; the runner's own summary is the source for both numbers.

### Corrected test model

Task 2's party check exposed a fault in
`apps/web/test/negotiation-simulation.test.ts`: its throwaway wallet set the
`qor1` address to the `secp256k1` derivation while the contract terms used the
`eth_secp256k1` form. That is the same confusion ADR-0009 was written to stop.
The test now derives the contract party address by decoding the `qor1` bytes, so
`parties_match_wallets` is exercised against the same bytes the check compares.
No assertion was weakened; the offer is still required to be eligible.

The privacy-footprint action count changed from 12 to 14 because `expire` and
`markDefault` were added. The count assertion was updated with the two new
actions, not relaxed.

## What is NOT built

- No deployment, no live transaction and no live loan. `apps/web/public/deployment.json`
  keeps `settlement: null`, so every money button is disabled in the shipped
  config.
- The dashboard was not opened in a browser. Layout, CSS, focus outlines and the
  canvas-free rendering are covered by jsdom tests at most; the visual run is
  PENDING in `docs/evidence/phase-11-owner-run.md`.
- The loan book is session memory only. Negotiation state is still in page memory.
- No websocket and no push: a ten-second interval plus a manual refresh.
- The landing page is a placeholder; Step 12 fills it.
- `scripts/write-deployment-config.mjs` has never run against a deployment,
  because none exists.

## ASSUMPTIONS

- The real-network tests live in `packages/contracts/test` and import the built
  controller, rather than inside `packages/loan-controller`, so the controller
  package stays free of Hardhat. The package itself has only pure unit tests.
- The injected `verifyConfirmations` in the real suite returns a labelled stub,
  because the relay confirmation flow is already covered by
  `apps/web/test/negotiation-simulation.test.ts`. The chain part of `propose` is
  real.
- The receipt poll defaults to 30 attempts one second apart; tests inject a
  shorter poll.
- The bundle budget now applies to the entry chunk, with a separate total cap.
  This is recorded in ADR-0020 decision 10 with the measured sizes.
- The `controllerOverride` prop on `LoanArea` exists only as a test seam. The app
  never supplies it; it does not create a second way to reach the chain.

## Owner commands

```powershell
# Read-only deployment config, only after the Phase 6 verifier passes
node scripts/write-deployment-config.mjs --input owner-deploy.json

# Local build and checks
pnpm test
pnpm lint
pnpm typecheck
pnpm format:check
pnpm docs:check
pnpm --filter @loanshark/web build
pnpm --filter @loanshark/web check:bundle
```

The live run steps are in `docs/evidence/phase-11-owner-run.md`. The assistant
does not send, sign or deploy.

## Confirmation

No secret was read, printed, read from disk or stored during this step. No
recovery phrase, private key or seed was requested from the owner. No transaction
was sent and no contract was deployed.
