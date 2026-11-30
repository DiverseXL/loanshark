// Status chips. A chip always carries text; colour is secondary (ADR-0022).

import type { Chip, Clock, Deal, DealView, LoanState } from "./types.js";

const CLOSED: ReadonlySet<LoanState> = new Set([
  "Repaid",
  "Cancelled",
  "Expired",
  "Refunded",
]);

function isOverdue(deal: Deal, clock: Clock): boolean {
  if (deal.loan === null) return false;
  const { state, terms } = deal.loan;
  if (state === "Defaulted") return true;
  if (state !== "Active") return false;
  if (clock.chainNow === null) return false;
  return clock.chainNow > terms.dueDate + terms.graceSeconds;
}

/** The chip for one deal. Unknown data produces Unknown, never a guess. */
export function chipFor(deal: Deal, clock: Clock = { chainNow: null, localNow: 0 }): Chip {
  if (deal.unknownReason !== null) return { label: "Unknown", tone: "bad" };
  if (deal.role === "neither") return { label: "Unknown", tone: "bad" };
  if (deal.loan === null) {
    // A negotiation, not yet an on-chain loan.
    if (deal.negotiation === null) return { label: "Unknown", tone: "bad" };
    if (deal.negotiation.direction === "received") {
      return { label: "Waiting on you", tone: "good" };
    }
    return { label: "Waiting on them", tone: "neutral" };
  }
  const state = deal.loan.state;
  if (CLOSED.has(state)) return { label: "Closed", tone: "closed" };
  if (isOverdue(deal, clock)) return { label: "Overdue", tone: "bad" };
  if (state === "Active") return { label: "Active", tone: "good" };
  if (state === "Proposed") {
    return deal.role === "lender"
      ? { label: "Waiting on you", tone: "good" }
      : { label: "Waiting on them", tone: "neutral" };
  }
  if (state === "Funded") {
    return deal.role === "borrower"
      ? { label: "Waiting on you", tone: "good" }
      : { label: "Waiting on them", tone: "neutral" };
  }
  return { label: "Unknown", tone: "bad" };
}

/** Adds the chip and the on-chain state to a deal for rendering. */
export function viewOf(deal: Deal, clock: Clock): DealView {
  return { ...deal, chip: chipFor(deal, clock), loanState: deal.loan?.state ?? null };
}
