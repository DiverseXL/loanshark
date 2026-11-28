// Public exports for @loanshark/loan-controller.
//
// Pure TypeScript. No React, no browser global, no key material and no clock of
// its own: the provider, the native account, the confirmation verifier, the
// clock and the receipt poll are all injected. See ADR-0020.

export { LoanController, diffTerms, encodeAction } from "./controller.js";
export { evaluateGuard } from "./guard.js";
export type { GuardInput, GuardResult } from "./guard.js";
export { readCall, readLatestBlockTime, readLoan, readState, readTerms } from "./read.js";
export type { ReadResult } from "./read.js";
export {
  DEFAULT_RECEIPT_POLL,
  DEFAULT_RPC_TIMEOUT_MS,
  MAX_UINT256,
  POLL_STATES,
} from "./constants.js";
export type {
  ActionId,
  ActionResult,
  Address,
  ApproveInput,
  BlockCode,
  BlockReason,
  Bytes32,
  ConfirmationEvidence,
  ControllerDeps,
  FundInput,
  LoanControllerConfig,
  LoanRead,
  LoanStateView,
  PartyMoney,
  ProposeInput,
  RpcRequest,
  Terms,
  TokenConfig,
  TxLifecycle,
  TxRecord,
} from "./types.js";
