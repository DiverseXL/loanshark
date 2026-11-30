// Discovery types. Every failure is a typed UNKNOWN with a reason, never an
// empty "no loans" claim (ADR-0022).

import type {
  ChainLoan,
  Deal,
  DealEvidence,
  OpenedOffer,
  RelayItem,
} from "@loanshark/dashboard-model";

export type DiscoveryFailureCode =
  | "NO_WALLET"
  | "NOT_DEPLOYED"
  | "NO_DEPLOYMENT_BLOCK"
  | "RPC_ERROR"
  | "MALFORMED_LOGS";

export type DiscoveryUnknown = {
  readonly status: "unknown";
  readonly code: DiscoveryFailureCode;
  readonly reason: string;
};

export type DiscoveredLoan =
  | { readonly status: "ok"; readonly loanId: string; readonly loan: ChainLoan }
  | { readonly status: "unknown"; readonly loanId: string; readonly reason: string };

export type DiscoveryResult =
  | {
      readonly status: "ok";
      readonly evmAddress: string;
      readonly loans: readonly DiscoveredLoan[];
      /** The largest block range the RPC accepted, recorded for the evidence. */
      readonly range: number;
      readonly latestBlock: number;
    }
  | DiscoveryUnknown;

export interface DiscoveryConfig {
  readonly chainId: number;
  readonly settlement: string | null;
  /** Discovery starts here. Absent means UNKNOWN, never a scan from zero. */
  readonly deploymentBlock: number | null;
  readonly tokens: readonly {
    readonly label: string;
    readonly address: string;
    readonly decimals: number;
  }[];
  /** The upper bound the downward probe starts from. */
  readonly maxRange?: number;
}

/** The EIP-1193-shaped read surface the discovery layer uses. */
export type RpcRequest = (method: string, params: unknown[]) => Promise<unknown>;

/** The metadata shape the relay returns. No ciphertext is read here. */
export interface RelayMetadata {
  readonly id: string;
  readonly kind: "request" | "offer";
  readonly loanRef: string;
  readonly senderW: string;
  readonly recipientW: string;
  readonly createdAt: string;
}

export interface RelaySource {
  getInbox(
    walletAddress: string,
  ): Promise<
    { ok: true; value: RelayMetadata[] } | { ok: false; refusal: string; message: string }
  >;
  getOutbox(
    walletAddress: string,
  ): Promise<
    { ok: true; value: RelayMetadata[] } | { ok: false; refusal: string; message: string }
  >;
}

export interface DiscoveryDeps {
  readonly request: RpcRequest;
  /** The relay client, or null when there is no session. */
  readonly relay?: RelaySource | null;
  /** For deterministic tests. Defaults to the real clock. */
  readonly sleep?: (ms: number) => Promise<void>;
}

export interface ChainEvent {
  readonly event: string;
  readonly blockNumber: bigint;
  readonly blockTime: bigint | null;
  readonly args: Readonly<Record<string, unknown>>;
}

export type ActivityResult =
  | { readonly status: "ok"; readonly events: readonly ChainEvent[] }
  | DiscoveryUnknown;

export interface LoadDealsInput {
  /** The connected wallet, bech32 or 0x. */
  readonly me: string | null;
  /** The relay's wallet address. Defaults to `me` when it is bech32. */
  readonly walletW?: string | null;
  readonly config: DiscoveryConfig;
  readonly deps: DiscoveryDeps;
  /** Offers already opened and verified locally, keyed by requestId. */
  readonly openedOffers?: readonly OpenedOffer[];
  readonly evidence?: Readonly<Record<string, DealEvidence>>;
}

export interface LoadDealsResult {
  readonly status: "ok" | "unknown";
  readonly code?: DiscoveryFailureCode;
  readonly reason: string | null;
  /** Deals from whatever could be read; empty only when nothing was read. */
  readonly deals: readonly Deal[];
  readonly chainNow: bigint | null;
  readonly range: number | null;
  /** A label for the relay half: a MOCK, a failure, or null. */
  readonly relayNote: string | null;
}
