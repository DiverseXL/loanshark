// Public exports for @loanshark/loan-discovery.
//
// Pure TypeScript behind an injected EIP-1193-shaped request and relay client.
// No React, no browser global, no key material and no transaction path.

export { loadDeals } from "./deals.js";
export {
  discoverLoans,
  fetchActivity,
  proposalTopics,
  readChainNow,
} from "./discover.js";
export {
  collectProposalLogIds,
  isAddress,
  isRangeTooLargeError,
  loanIdOfLog,
  probeRange,
  SETTLEMENT_EVENTS_ABI,
} from "./logs.js";
export type { RangeProbe, RawLog } from "./logs.js";
export type {
  ActivityResult,
  ChainEvent,
  DiscoveredLoan,
  DiscoveryConfig,
  DiscoveryDeps,
  DiscoveryFailureCode,
  DiscoveryResult,
  DiscoveryUnknown,
  LoadDealsInput,
  LoadDealsResult,
  RelaySource,
  RpcRequest,
} from "./types.js";
