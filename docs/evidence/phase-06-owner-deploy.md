# Phase 6 owner deployment evidence

Status: NOT RUN. The owner has not supplied a deployment result. Every field below is OWNER-SUPPLIED and blank. The assistant has not sent, signed or approved any transaction.

Follow `docs/evidence/phase-06-owner-checklist.md`.

## Owner-pasted JSON block

Paste the block from the panel's "Copy JSON block" button here, unedited:{
  "chainIds": {
    "native": "qorechain-diana",
    "evm": "0x2648"
  },
  "account": "0xBDbE07400e9E07B4E0BBf795bC7ecd4E6028882c",
  "transactions": [
    {
      "step": "lane",
      "label": "EVM lane check: send 0 value to my own address",
      "txHash": "0xf624e145fd61af84b5d4f329d7a6d81b8136a14dac33e97b66c178d9313de648",
      "blockNumber": "0xa5f9d2",
      "receiptStatus": "0x1",
      "status": "confirmed"
    },
    {
      "step": "testusd",
      "label": "Deploy TestUSD",
      "txHash": "0xbf14f1e85457fe822363fb7ee24893628ecc5b3a5c864af9c5a76d2ef55ef85f",
      "blockNumber": "0xa5f9f3",
      "receiptStatus": "0x1",
      "status": "confirmed"
    },
    {
      "step": "settlement",
      "label": "Deploy LoanSettlement",
      "txHash": "0x94ad3d95325f505e6545b4b2fbb60b52ff37039b29c35485a35fa163464b85ed",
      "blockNumber": "0xa5fa0c",
      "receiptStatus": "0x1",
      "status": "confirmed"
    },
    {
      "step": "mint",
      "label": "Mint 1000 tUSD to my account",
      "txHash": "0x98306a727490edba1abfef7109ec9dbc173f6659a5fd1b1a9a84277179e3fe4e",
      "blockNumber": "0xa5fa20",
      "receiptStatus": "0x1",
      "status": "confirmed"
    }
  ],
  "deployed": {
    "testUsd": "0x36fa33c5b4ee1642250da49243b87112faec6493",
    "loanSettlement": "0x3f6ae4e13f7af75a849d39c94f663f3ddf6c921c"
  },
  "fusd": "0x97143B771D34ddb9130b807b135Ae675A5a963CA"
}

```json
OWNER-SUPPLIED
```

## Owner notes

| Item | OWNER-SUPPLIED |
|---|---|
| Date and time (UTC) | OWNER-SUPPLIED |
| Commit used | OWNER-SUPPLIED |
| Connected EVM account | OWNER-SUPPLIED |
| Step 1 lane check outcome | OWNER-SUPPLIED |
| TestUSD address | OWNER-SUPPLIED |
| LoanSettlement address | OWNER-SUPPLIED |
| Mint outcome (optional) | OWNER-SUPPLIED |
| Verifier exit code | OWNER-SUPPLIED |
| Explorer observation | OWNER-SUPPLIED |

## Verifier

The read-only verifier report belongs in `docs/evidence/phase-06-verify.md`. It is owned by the script; do not hand-edit its checks or results.
