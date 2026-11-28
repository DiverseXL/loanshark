# Phase 11 Task 6: explorer link format (read-only)

Date: 2026-11-28. Read-only fetches only. No transaction was sent and no wallet
was opened.

## What was fetched

| Source | What it establishes |
|---|---|
| `https://explore.qore.network` (home page, read-only) | The explorer is a separate app with a Testnet/Mainnet toggle. Its navigation exposes `/blocks`, `/txs` and `/validators`. The home page opened on mainnet (`qorechain-vladi`, EVM 9801). |
| `https://docs.qorechain.io/dashboard/explorer` (fetched read-only) | Routes: `/txs`, `/tx/{hash}`, `/address/{qor1... or 0x...}`, `/block/{height}`. The search accepts a `qor1...` or `0x...` address. An EVM `0x` hash in the *native* explorer shows "Transaction Not Found"; the documented EVM-hash page is `dashboard.qorechain.io/explorer/tx/0x<hash>`, whose network selector defaults to mainnet and must be switched to Testnet. |
| `https://github.com/qorechain/qorechain-explorer` README (fetched read-only) | The same routes: Block `/block/{height}`, Transaction `/tx/{hash}`, Account `/address/{qor1...|0x...}`. The Testnet/Mainnet toggle is cookie-based (`qore-network`) and defaults to mainnet. |

Raw excerpts used:

- "explore.qore.network is a separate, explorer-only web app. It opens on mainnet and has a Testnet / Mainnet toggle in its header. Routes: /txs, /tx/{hash} ... /address/{qor1... or 0x...}".
- "explore.qore.network. Native transaction IDs only, so an EVM 0x hash is not found there. Use the Dashboard explorer for an EVM hash ... Its Testnet / Mainnet selector also matters."
- "dashboard.qorechain.io/explorer/tx/0x<EVM hash> accepts the EVM hash as-is, with 0x. The explorer reads the network selected in the Dashboard network selector (mainnet by default, remembered in your browser), so a testnet hash shows 'Transaction Not Found' until you switch the selector to Testnet."

## Decision

No deep link is constructed for an EVM transaction hash in this build.

Reason: this project's settlement transactions are EVM transactions with `0x`
hashes. `explore.qore.network/tx/0x<hash>` is documented not to find them, and
the one documented EVM-hash page opens on mainnet unless the owner changes a
stored network selector. Neither is a URL that reliably opens this loan's
testnet transaction.

Shipped behaviour:

- The transaction hash is shown as text with a Copy button.
- The link is to the verified explorer home, `https://explore.qore.network`.
- `apps/web/src/loans/explorer.ts` returns `null` from `deepLinkFor` for both
  kinds. A static test pins this, so a deep link cannot be added without a
  deliberate change.

A deep link may be added only after the exact Testnet EVM transaction URL is
verified by opening it in a browser and recorded here.

## What this file does not prove

- It does not prove a testnet EVM transaction page opens correctly.
- It does not prove the explorer's behaviour at the deadline; the pages may
  change.
- It does not prove any transaction exists. No transaction hash appears in this
  file.
