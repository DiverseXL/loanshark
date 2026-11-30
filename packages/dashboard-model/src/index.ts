// Public exports for @loanshark/dashboard-model.
//
// Pure TypeScript. No React, no browser global, no clock of its own: the chain
// clock, the local clock and the wallet are passed in. See ADR-0022.

export { attentionItems } from "./attention.js";
export { chipFor, viewOf } from "./chip.js";
export { countdown } from "./countdown.js";
export type { Countdown } from "./countdown-types.js";
export { kpis } from "./kpis.js";
export { isParty, mergeDeals } from "./merge.js";
export type { DealEvidence } from "./merge.js";
export { deriveRole, formatTokenAmount, normalizedAddress } from "./role.js";
export type {
  AttentionItem,
  ChainLoan,
  Chip,
  Clock,
  ConfirmationState,
  Deal,
  DealView,
  Kpis,
  LoanState,
  Negotiation,
  OpenedOffer,
  RelayItem,
  Role,
  TermsLike,
  TokenInfo,
  TokenKpi,
  VerificationState,
} from "./types.js";
