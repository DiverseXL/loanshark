// Public types for @loanshark/dashboard-model.
//
// Pure data and functions. No React, no browser global, no clock of its own:
// the chain clock, the local clock and the wallet are all passed in.

/** The loan states, in the contract enum's declaration order. */
export type LoanState =
  | "None"
  | "Proposed"
  | "Funded"
  | "Active"
  | "Defaulted"
  | "Repaid"
  | "Cancelled"
  | "Expired"
  | "Refunded";

export type Role = "borrower" | "lender" | "neither";

export type VerificationState = "verified" | "missing" | "unknown";

export interface TokenInfo {
  readonly label: string;
  readonly address: string;
  readonly decimals: number;
}

/** The ten on-chain terms, as the contract reports them. */
export interface TermsLike {
  readonly borrower: string;
  readonly lender: string;
  readonly token: string;
  readonly principal: bigint;
  readonly interest: bigint;
  readonly dueDate: bigint;
  readonly graceSeconds: bigint;
  readonly fundingDeadline: bigint;
  readonly claimDeadline: bigint;
  readonly salt: string;
}

/** One loan as discovery reads it from the chain. */
export interface ChainLoan {
  readonly loanId: string;
  readonly state: LoanState;
  readonly terms: TermsLike;
  readonly token: TokenInfo | null;
  readonly principal: bigint;
  readonly interest: bigint;
  readonly totalDue: bigint;
  readonly repaid: bigint;
  readonly outstanding: bigint;
  readonly withdrawable: bigint;
  readonly latestBlockTime: bigint | null;
}

/** One relay metadata record, already known to be verified or not. */
export interface RelayItem {
  readonly id: string;
  readonly kind: "request" | "offer";
  /** The `requestId` (the relay's `loanRef`). */
  readonly requestId: string;
  readonly senderW: string;
  readonly recipientW: string;
  readonly createdAt: string;
  readonly direction: "received" | "sent";
}

/**
 * An offer that was opened locally. `loanId` is the commitment recomputed from
 * the terms under the deployment domain; it is null when the offer was not
 * opened (the seal account is locked) or the recomputation failed.
 */
export interface OpenedOffer {
  readonly requestId: string;
  readonly loanId: string | null;
  readonly terms: TermsLike | null;
  readonly verified: boolean;
  readonly eligible: boolean | null;
  readonly failedChecks: number | null;
}

export interface Negotiation {
  readonly requestId: string;
  /** Direction of the offer when there is one, otherwise of the request. */
  readonly direction: "received" | "sent";
  readonly borrowerW: string | null;
  readonly lenderW: string | null;
  readonly offer: OpenedOffer | null;
  readonly receivedAt: string | null;
  readonly verified: boolean;
}

export interface ConfirmationState {
  readonly borrower: VerificationState;
  readonly lender: VerificationState;
}

export interface Deal {
  readonly id: string;
  readonly requestId: string | null;
  readonly loanId: string | null;
  readonly onChain: boolean;
  readonly role: Role;
  readonly loan: ChainLoan | null;
  readonly negotiation: Negotiation | null;
  readonly confirmations: ConfirmationState;
  /** Signed terms against `termsOf(loanId)`; `unknown` when it cannot be read. */
  readonly termsMatch: boolean | "unknown";
  readonly latestBlockTime: bigint | null;
  /** Set when a required read failed. Such a deal is shown as Unknown. */
  readonly unknownReason: string | null;
}

export interface Chip {
  readonly label:
    | "Waiting on you"
    | "Waiting on them"
    | "Active"
    | "Overdue"
    | "Closed"
    | "Unknown";
  /** Styling only. The label always carries the meaning. */
  readonly tone: "neutral" | "good" | "bad" | "closed";
}

export interface DealView extends Deal {
  readonly chip: Chip;
  readonly loanState: LoanState | null;
}

export interface AttentionItem {
  readonly id: string;
  readonly dealId: string;
  readonly role: "borrower" | "lender" | "unknown";
  readonly title: string;
  /** The single action a button would take, in words. */
  readonly action: string;
  /** A deadline the item is about, or null. */
  readonly deadline: bigint | null;
  /** Lower is more urgent when deadlines tie. */
  readonly severity: number;
  readonly unknown: boolean;
}

export interface Clock {
  /** The latest block timestamp, or null when it could not be read. */
  readonly chainNow: bigint | null;
  /** The local wall clock, unix seconds. */
  readonly localNow: number;
}

export interface TokenKpi {
  readonly token: TokenInfo;
  /** Borrowing: loans in an active money state. Lending: loans funded out. */
  readonly count: number;
  /** Borrowing. */
  readonly totalOutstanding: bigint;
  /** Lending: principal currently out. */
  readonly principalOut: bigint;
  /** Lending: total due minus principal for loans out. */
  readonly interestExpected: bigint;
  /** Both roles: everything repaid so far. */
  readonly repaidSoFar: bigint;
  /** Lending: what can be withdrawn now. */
  readonly withdrawableNow: bigint;
  /** Borrowing: the next due date among active loans, or null. */
  readonly nextDueDate: bigint | null;
}

export interface Kpis {
  readonly borrowing: readonly TokenKpi[];
  readonly lending: readonly TokenKpi[];
}
