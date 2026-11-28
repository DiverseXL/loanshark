# Phase 11 owner run: one loan from propose to repay

Status: OWNER-SUPPLIED. Every result field below is blank until the owner runs
the steps. An agent cannot fill it, and no field may be copied from a local test.

This is the live testnet run. The repository's local results are in
`phase-11-result.md` and are labelled local. Nothing here is a claim until the
owner records it.

Read this whole page first. The wallet approves one transaction at a time. If a
step fails, stop and record the exact error text; do not retry blindly.

## Preconditions

1. Step 11 is committed and `git status` is clean.
2. QoreX is on QoreChain Diana (EVM chain ID 9800) and the active native account
   is the coin-60 account `qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn`.
3. The owner has run the Phase 6 deployment and the Phase 6 verifier passed, so
   a `LoanSettlement` address exists.
4. `apps/web/public/deployment.json` has been written by
   `node scripts/write-deployment-config.mjs --input <panel-json>` and its
   `settlement` is not null.
5. Test token balances exist on both accounts (faucet or a TestUSD mint by the
   owner).

## Steps

Run `pnpm --filter @loanshark/web build` then `pnpm --filter @loanshark/web preview`,
and open the printed URL. Start the relay separately with `pnpm relay` if the
negotiation screens are used.

For each step record the exact wallet screen text before approving. The wallet
shows a simulation and a one-transaction authorisation window; compare the
recipient and the amount with the page before approving.

| Step | Action | Expected page state | Expected wallet text | Record |
|---|---|---|---|---|
| 0 | Open `#/loans` | "Contracts: not deployed" is absent; the loan list is empty | none | deployment.json settlement: |
| 1 | Setup: connect QoreX, create or unlock the seal account | identity MATCH in the top bar | none | identity state: |
| 2 | Borrower: send a request to the lender's W | request envelope id shown | none | request id: |
| 3 | Lender: open the request, compose an offer, send it | offer envelope id and loan id shown | none | offer envelope id: |
| 4 | Borrower: refresh offers, read the checks, Accept | every check PASS; Accept becomes available | one message signature | loan id: |
| 5 | Borrower: Propose loan | transaction list shows AwaitingSignature then Submitted then Confirmed | simulation, recipient = settlement, data shown | tx hash / block: |
| 6 | Lender: Approve exactly the principal | allowance panel shows the exact principal | approval amount = principal, no unlimited value | approval tx hash: |
| 7 | Lender: Fund the loan | loan state Funded; money panel outstanding 0 | recipient = settlement | fund tx hash / block: |
| 8 | Borrower: Claim the principal | state Active; outstanding = principal plus interest | recipient = settlement | claim tx hash / block: |
| 9 | Borrower: Approve exactly 40 percent of total due, then Repay that amount | repaid and outstanding update | two approvals, each exact | approve hash / repay hash: |
| 10 | Lender: Withdraw credited repayments | withdrawable returns to 0 | recipient = lender | withdraw tx hash: |
| 11 | Borrower: Approve exactly the remainder, then Repay it | state Repaid; outstanding 0 | two approvals, each exact | approve hash / repay hash: |
| 12 | Lender: Withdraw the remainder | withdrawable 0 | recipient = lender | withdraw tx hash: |
| 13 | Click Export evidence | one JSON block appears | none | paste it in the block below |

## Exact errors observed

Record the wallet's text verbatim. Do not paraphrase, and do not record a
rejection as a success.

```
(error 1)
```

## Exported evidence block

Paste the JSON from the Export evidence button here unchanged.

```json
(owner pastes the exported block here)
```

## Owner sign-off

- I confirm every hash above came from QoreX on Diana and not from a local run.
- I confirm no seed phrase or private key was typed into this page.
- I confirm the amounts were compared with the wallet screen before approving.

Signed: ____________________  Date: ____________
