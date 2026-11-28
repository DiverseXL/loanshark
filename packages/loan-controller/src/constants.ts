// Constants the controller needs. These mirror LoanSettlement.sol; the contract
// tests read the same names, so a rename fails there rather than here.

/** Solidity `LoanSettlement.State`, in declaration order. */
export const POLL_STATES = [
  "None",
  "Proposed",
  "Funded",
  "Active",
  "Defaulted",
  "Repaid",
  "Cancelled",
  "Expired",
  "Refunded",
] as const;

/** 2^256 - 1. An approval of this value is refused before any estimate. */
export const MAX_UINT256 = 2n ** 256n - 1n;

/** The default bounded receipt poll: 30 attempts, one second apart. */
export const DEFAULT_RECEIPT_POLL = { attempts: 30, intervalMs: 1_000 } as const;

/** The preflight's default per-call timeout. */
export const DEFAULT_RPC_TIMEOUT_MS = 10_000;
