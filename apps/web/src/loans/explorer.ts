// Explorer links (Step 11 Task 6).
//
// Verified 2026-11-28 from https://docs.qorechain.io/dashboard/explorer and the
// explorer README at github.com/qorechain/qorechain-explorer (read-only):
//   - explore.qore.network routes are /tx/{hash}, /address/{qor1 or 0x} and
//     /block/{height}.
//   - explore.qore.network accepts NATIVE transaction ids only. An EVM 0x hash
//     returns "Transaction Not Found" there.
//   - The documented EVM hash page is dashboard.qorechain.io/explorer/tx/0x<hash>,
//     whose network selector defaults to mainnet and must be switched to Testnet.
//   - explore.qore.network's Testnet/Mainnet toggle is cookie-based and defaults
//     to mainnet.
//
// Therefore no deep link is constructed for an EVM transaction hash in this
// build: a testnet EVM hash has no URL that is both verified and opens on the
// testnet without a manual network switch. The hash is shown with a Copy button
// and the link goes to the explorer home only. A deep link may be added only
// after a format is verified for testnet EVM hashes.

/** The verified explorer home. Nothing deeper is linked from this build. */
export const EXPLORER_HOME = "https://explore.qore.network";

/**
 * Returns a deep link only when the format was verified for this kind. It is
 * always null today; the caller must render the Copy button and the home link.
 */
export function deepLinkFor(_kind: "tx" | "address", _value: string): string | null {
  return null;
}
