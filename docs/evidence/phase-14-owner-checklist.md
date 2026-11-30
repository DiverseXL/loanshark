# Step 14 owner checklist: the live two-party run

**OWNER-SUPPLIED.** Every result field below is blank. The assistant did not run
this and cannot fill it in. A blank field is evidence of a missing step, not a
pass.

This checklist exercises the unified dashboard: one shell, automatic loan
discovery from the wallet, the attention queue and the borrower and lender
views.

## Before you start

1. A deployed `LoanSettlement` and `TestUSD` on QoreChain Diana, recorded through
   `node scripts/write-deployment-config.mjs --input <panel-json>`.
2. `deployment.json` must now contain a numeric `deploymentBlock` for the
   settlement contract. If it is `null`, Overview says discovery is UNKNOWN and
   will not scan from block zero.
3. Two Chrome profiles, each with QoreX and a distinct coin-60 account. Do not
   paste a seed phrase into the app; it never asks for one.
4. Start the relay: `pnpm relay`. Check `GET /v1/health` returns `{"ok":true}`.

Record the environment:

| Field | Result |
|---|---|
| Date and time (UTC) | |
| `deployment.json` settlement address | |
| `deployment.json` deploymentBlock | |
| `deployment.json` tokens (label, address, decimals) | |
| Relay URL and health response | |
| Root commit under test | |

## Profile A: borrower

| Step | What you should see | Result |
|---|---|---|
| Open `#/overview` | One navy shell, sidebar, wallet block; no cream page and no second top bar | |
| Connect | Short address, chain chip, identity chip, seal chip, token balances | |
| Open Setup from the sidebar | Setup renders inside the same shell (no layout jump) | |
| Open Diagnostics and Readiness from the sidebar | Both stay inside the same shell | |
| Seal account and publish card and binding | The existing Setup actions, unchanged | |
| Create a request to Profile B | Request sent; Requests page shows it under Sent | |
| Lending tab / attention queue | Profile B's request appears under Received for B, not for A | |

Record the request id: ______

## Profile B: lender

| Step | What you should see | Result |
|---|---|---|
| Open `#/overview` | The same shell; the attention queue says "Review the request" | |
| Open the request | The sealed request opens only when the seal account is unlocked | |
| Send an offer | Offer sent; Profile A's attention queue says "Review the offer" | |
| Borrower accepts and both confirm | Confirmations verified in the detail; "Propose the loan" appears for A | |

Record the offer id and the loan id: ______

## Both profiles: discovery and the loan

| Step | What you should see | Result |
|---|---|---|
| Profile A proposes the loan | Loan appears for both profiles without adding an id by hand | |
| Reload Profile B's browser | The loan is still found from the chain (discovery, not session state) | |
| Profile B approves the exact amount and funds | Attention: A "Claim your funds before...", B "Waiting for the borrower to claim" | |
| Profile A claims | State Active for both; the timeline shows the chain events | |
| Profile A repays part | Outstanding drops for both; B sees "Withdraw <amount>" | |
| Profile B withdraws | Withdrawable returns to zero | |
| Wait 10 seconds without touching anything | "last updated" changes and the figures stay the same | |
| Stop the relay or return a bad RPC URL | The last good data stays visible marked STALE, with a reason and Retry | |

Record each transaction hash and receipt status: ______

## What to write down

- The exact wallet text for each prompt, copied unchanged.
- Every transaction hash and whether the receipt status was `0x1`.
- The timeline event names in order for the loan.
- Any UNKNOWN banner and its reason.
- Any place where the app asked for, printed or stored a secret. The correct
  answer is "nowhere". If you see one, stop and record it.

## Result

| Field | Result |
|---|---|
| Live two-party run complete (yes/no) | |
| Discovery found the loans after a reload (yes/no) | |
| Both roles saw the correct attention items (yes/no) | |
| Stale state shown on a failed refresh (yes/no) | |
| Any secret requested or printed (yes/no) | |
| Notes | |
