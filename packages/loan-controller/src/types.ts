// Public types for the loan controller (ADR-0020).
//
// The controller is pure TypeScript. It imports no React, no browser global and
// no test helper. Every chain read and every wallet request goes through an
// injected function, so the same code runs against the real in-process Hardhat
// network, a MOCK provider and (when an owner supplies a deployment) QoreX.

import type { Terms } from "@loanshark/agreement";
import type { PreflightCheck } from "@loanshark/preflight";

export type { Terms };
export type Address = `0x${string}`;
export type Bytes32 = `0x${string}`;

/** One token the deployment allows, with the label and decimals the UI shows. */
export interface TokenConfig {
  readonly label: string;
  readonly address: Address;
  readonly decimals: number;
}

/**
 * The runtime deployment config. No address is compiled in: the app loads this
 * from `/deployment.json`, and `settlement: null` disables every money action.
 */
export interface LoanControllerConfig {
  readonly chainId: number;
  readonly settlement: Address | null;
  readonly tokens: readonly TokenConfig[];
  /** Optional keccak256 of the expected runtime code (ADR-0013 verifier). */
  readonly expectedRuntimeCodeHash?: Bytes32;
}

/** The one JSON-RPC surface the controller uses. Same shape as EIP-1193 `request`. */
export type RpcRequest = (method: string, params: unknown[]) => Promise<unknown>;

/** Both confirmations for one loan, as verified by the app's relay client. */
export interface ConfirmationEvidence {
  readonly loanId: Bytes32 | null;
  readonly borrower: { readonly verified: boolean; readonly reason?: string };
  readonly lender: { readonly verified: boolean; readonly reason?: string };
}

export interface ControllerDeps {
  /** The provider. The only way this module reaches a node or a wallet. */
  readonly request: RpcRequest;
  /** The active native `qor1` account, for the ADR-0009 account guard. */
  readonly nativeAccount: () => Promise<string | null>;
  /**
   * Verifies both agreement confirmations for a loan id through the app's
   * relay-client verifier. `propose` is refused when this is absent or does not
   * return two verified confirmations.
   */
  readonly verifyConfirmations?: (loanId: Bytes32) => Promise<ConfirmationEvidence>;
  /** Wall clock in unix seconds. Injected so tests do not read the real clock. */
  readonly now?: () => number;
  /** Sleep between receipt polls. Injected so tests do not wait. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Per-call RPC timeout for the preflight. Defaults to 10 seconds. */
  readonly timeoutMs?: number;
  /** Bounded receipt poll. Defaults to 30 attempts 1000 ms apart. */
  readonly receiptPoll?: { readonly attempts: number; readonly intervalMs: number };
}

/** The lifecycle states of one attempted action (ADR-0020 decision 2). */
export type TxLifecycle =
  | "AwaitingSignature"
  | "Submitted"
  | "Confirmed"
  | "Reverted"
  | "Rejected"
  | "Timeout"
  | "Unknown";

export type ActionId =
  | "propose"
  | "approve"
  | "fund"
  | "claim"
  | "repay"
  | "withdraw"
  | "cancel"
  | "expire"
  | "refund"
  | "markDefault";

/** One attempted action, as the transaction list renders it. */
export interface TxRecord {
  readonly id: string;
  readonly action: ActionId;
  readonly lifecycle: TxLifecycle;
  readonly hash: Bytes32 | null;
  /** The raw receipt status, `0x1` or `0x0`, or null before a receipt. */
  readonly receiptStatus: "0x1" | "0x0" | null;
  readonly blockNumber: bigint | null;
  /** The wallet's exact rejection object, untouched, or null. */
  readonly error: unknown;
  readonly message: string;
  /** The public fields this action exposes, from the privacy footprint. */
  readonly publicFields: readonly string[];
}

/** Why an action did not reach the chain. Every code is a distinct outcome. */
export type BlockCode =
  | "NOT_DEPLOYED"
  | "BUSY"
  | "WALLET_UNREADABLE"
  | "ACCOUNT_MISMATCH"
  | "PREFLIGHT_BLOCKED"
  | "PREFLIGHT_UNKNOWN"
  | "SIGNED_TERMS_MISMATCH"
  | "COMMITMENT_MISMATCH"
  | "CONFIRMATIONS_MISSING"
  | "PARTIES_MISMATCH"
  | "AMOUNT_INVALID"
  | "TERMS_UNREADABLE"
  | "READ_UNKNOWN";

export interface BlockReason {
  readonly code: BlockCode;
  readonly message: string;
  /** Named field for a terms or commitment mismatch. */
  readonly field?: string;
  /** Preflight checks when the block came from the preflight. */
  readonly checks?: readonly PreflightCheck[];
}

export type ActionResult =
  | {
      readonly status: "confirmed";
      readonly tx: TxRecord;
      /** The fresh contract read; null for `approve`, which is not a loan action. */
      readonly loan: LoanRead | null;
      /** The remaining allowance after an exact approval, read back. */
      readonly allowance?: bigint;
    }
  | { readonly status: "reverted"; readonly tx: TxRecord }
  | { readonly status: "rejected"; readonly tx: TxRecord }
  | { readonly status: "timeout"; readonly tx: TxRecord }
  | { readonly status: "unknown"; readonly tx: TxRecord | null; readonly reason: string }
  | { readonly status: "blocked"; readonly reason: BlockReason };

/** One party's token position. */
export interface PartyMoney {
  readonly address: Address;
  readonly balance: bigint;
  readonly allowance: bigint;
}

/** Everything the loan view needs, read fresh from the contract. */
export interface LoanStateView {
  readonly loanId: Bytes32;
  readonly state: string;
  readonly stateCode: number;
  readonly terms: Terms | null;
  readonly token: TokenConfig | null;
  readonly principal: bigint;
  readonly interest: bigint;
  readonly totalDue: bigint;
  readonly repaid: bigint;
  readonly outstanding: bigint;
  readonly withdrawable: bigint;
  readonly borrower: PartyMoney | null;
  readonly lender: PartyMoney | null;
  /** The latest block's timestamp, or null when it could not be read. */
  readonly latestBlockTime: bigint | null;
}

export type LoanRead =
  | { readonly status: "ok"; readonly loan: LoanStateView }
  | { readonly status: "not-deployed"; readonly reason: string }
  /** A read failed. Never rendered as state. */
  | { readonly status: "unknown"; readonly reason: string };

/** Input for `propose`: the signed terms and the wallet addresses behind them. */
export interface ProposeInput {
  readonly terms: Terms;
  readonly borrowerW: string;
  readonly lenderW: string;
}

/** Input for `fund`: the signed terms, their loan id and the party wallets. */
export interface FundInput {
  readonly loanId: Bytes32;
  readonly terms: Terms;
  readonly borrowerW: string;
  readonly lenderW: string;
}

export interface ApproveInput {
  readonly token: Address;
  readonly amount: bigint;
}
