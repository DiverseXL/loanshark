# ADR-0020: The loan controller, money flows and the dashboard shell

- Status: Accepted
- Date: 2026-11-27
- Step: 11

## Context

Step 10 delivered the sealed request and offer flow, both agreement
confirmations and the local offer evaluator. The contracts have been tested
locally since Step 3 but no UI path sent a settlement transaction. Step 11 adds
the money flow for one borrower and one lender per loan, and a dashboard shell
that shows a loan according to the connected wallet's role.

The project's operating contract forbids an agent-sent transaction, requires
that a signature is verified against the key registered on chain, and requires
that a transaction is never reported as a success without evidence. The UI must
therefore be a thin view over a tested module, and that module must prove the
loan it acts on is the loan the parties signed.

## Decisions

### 1. The controller is pure TypeScript behind an injected EIP-1193 provider

`packages/loan-controller` owns every money action. It receives:

- an EIP-1193 provider (`request({ method, params })`), the only way it reaches
  a node or a wallet;
- a deployment config (`chainId`, `settlement`, token addresses and decimals),
  loaded at runtime from `apps/web/public/deployment.json`;
- a function that returns the active native `qor1` account for the account
  guard;
- polling and clock injection points so tests do not sleep for real.

React calls the controller and renders its state. React does not encode
calldata, estimate gas, poll receipts or compare commitments. The controller
imports no React and no browser global.

### 2. Transaction lifecycle

Every send moves through a discriminated union:

`AwaitingSignature` -> `Submitted` -> `Confirmed` | `Reverted` | `Timeout`;
`Rejected` and `Unknown` are terminal for that attempt.

- `AwaitingSignature` exists before `eth_sendTransaction` returns.
- `Submitted` means a 32-byte hash was returned and a receipt is being polled.
- `Confirmed` requires **both** a mined receipt with `status = 0x1` **and** a
  fresh contract read showing the expected state (for example `stateOf` is
  `Funded` after `fund`). A receipt alone is never a success.
- `Reverted` means the receipt status is `0x0`.
- `Timeout` means no receipt within the bounded poll; it never unlocks the next
  step and its text says the transaction may still be mined.
- `Rejected` preserves the wallet's exact error object, unchanged, and is never
  retried.
- `Unknown` means an RPC read failed or returned something unusable. It is shown
  as unknown, never as success.

One transaction may be in flight per controller. A second click while a send is
in flight sends nothing.

### 3. Exact-amount approvals only

`approveExact(token, amount)` approves the exact principal before `fund` and the
exact repayment before `repay`. The controller refuses zero and refuses
`2^256 - 1` before any estimate. After the approval is confirmed and read back,
the UI shows the remaining allowance in base units. No unlimited approval is
offered anywhere.

### 4. Fund is gated on the signed agreement and the contract (C11)

Before `fund` the controller requires all of:

1. the commitment recomputed from the signed terms, at the configured chain id
   and settlement address, equals the `loanId`;
2. that `loanId` equals the contract's `commitmentOf(terms)` for the same terms;
3. `termsOf(loanId)` equals the signed terms field by field.

Any mismatch blocks the send with the differing field named. There is no
override in the UI.

### 5. Propose is gated on both confirmations

`propose` is refused unless a borrower confirmation and a lender confirmation
for the same `loanId` verify against both on-chain ML-DSA-87 keys, through the
existing relay-client verifier. A missing or unverified confirmation blocks the
send.

### 6. Party consistency: W and the Terms address are proven, not assumed

Request and offer payloads name the borrower and lender by wallet `qor1`
address. The contract names them by `0x` address. The controller decodes each
`qor1` address with `evmAddressOfBech32` (the bech32 payload, not a public-key
derivation) and requires the bytes to equal the corresponding `Terms` field.
A malformed bech32 address or a mismatch makes the offer ineligible and blocks
propose and fund. The check is `parties_match_wallets`.

### 7. QoreX authorises one transaction at a time

The owner's console observation (Step 11a, OWNER-SUPPLIED) records that QoreX
shows a simulation and opens a one-transaction authorisation window of about ten
minutes when an EVM send is approved. Where the wallet supports it, the window
is limited to the recipient. The UI therefore:

- tells the user to compare the recipient and amount on the wallet screen with
  the values shown on the page before approving;
- requests exactly one transaction per click and per approval;
- never batches sends and never retries a rejected request.

This is a wallet behaviour observed once by the owner, not a guarantee of the
protocol. The controller still treats every send as a single request.

### 8. Explorer links are only as deep as the verified format

A transaction hash is always shown as text with a Copy button. A deep link is
rendered only if the exact transaction and address URL formats were verified
from the explorer or the QoreChain documentation and recorded in the source
lock. Otherwise the page links to the explorer home page only. The repository
does not construct an unverified URL. Step 11 Task 6 records the result; when
the format cannot be verified the fallback above is the shipped behaviour.

### 9. Narrowed static hygiene rule

`eth_sendTransaction` may appear only in:

- `apps/web/src/deploy/flow.ts`, reached only from the deployment panel's click
  handler; and
- `packages/loan-controller/src` (the controller), reached only from a click
  handler in the loan area, never from an effect, a timer or a retry loop.

Everywhere else remains forbidden: `eth_sendRawTransaction`, `signAndBroadcast`,
`eth_signTransaction`, `wallet_sendCalls`, and signing of key-management
messages. The static test pins the two modules, the single call site in each and
the click-only callers.

## Consequences

- The controller can be tested against the real in-process Hardhat network
  wrapped as an EIP-1193 provider, with real contracts and real tokens, without
  a browser and without a live chain.
- The dashboard can be tested with a MOCK controller and a MOCK wallet; those
  tests do not prove the controller's chain behaviour.
- A transaction is slower to report than a receipt-only UI because every
  confirmation includes a read-back. That is deliberate.
- If the deployment config has `settlement: null`, every money button is
  disabled and the loan area says "not deployed".

### 10. Bundle policy after splitting the loan area

The loan area is a separate async chunk, loaded only on `#/loans` and
`#/loans/:id`. Measured in Step 11:

| Build | Entry chunk | Loan-area chunk | All JavaScript |
|---|---|---|---|
| Before the split | 673,655 bytes | none | 673,655 bytes |
| After the split | 579,604 bytes | 96,019 bytes | 675,623 bytes |

The 600 KiB budget is enforced against the entry chunk, which every route
loads. A separate 900 KiB total cap catches runaway growth across chunks. This
is a deliberate policy change, recorded here rather than made silently: the
previous checker summed every chunk and would have failed a build whose entry
chunk is inside the budget. The numbers above are from the production build
(`pnpm --filter @loanshark/web build`) and `check-web-bundle.mjs`.

## Not built in Step 11

- No live deployment and no live transaction. The only chain runs are read-only.
- No websocket and no push; the dashboard refreshes every ten seconds and on a
  manual button.
- No collateral, no interest-rate math and no multi-lender loans.
