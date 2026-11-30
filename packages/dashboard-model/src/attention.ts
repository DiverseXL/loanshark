// The attention queue. One pure rule per situation, each with a test.
//
// The queue is what tells a borrower or a lender what to do next. It is ordered
// by urgency: earliest deadline first, then severity. Unknown data produces an
// Unknown item with a reason, never a guessed instruction.

import { countdown } from "./countdown.js";
import { formatTokenAmount, normalizedAddress } from "./role.js";
import type { AttentionItem, Clock, Deal, TokenInfo } from "./types.js";

const HOUR = 3_600n;
const DUE_SOON = 72n * HOUR;

const item = (args: AttentionItem): AttentionItem => args;

function timeUntil(deadline: bigint, clock: Clock): string {
  const result = countdown(deadline, clock.chainNow, clock.localNow);
  if (result.status === "unknown") {
    return "an unknown time (the chain clock could not be read)";
  }
  return result.text;
}

function tokenOf(deal: Deal): TokenInfo | null {
  return deal.loan?.token ?? null;
}

function borrowerItems(deal: Deal, clock: Clock): AttentionItem[] {
  const items: AttentionItem[] = [];
  const offer = deal.negotiation?.offer ?? null;
  const loan = deal.loan;

  if (loan === null && offer !== null && offer.verified) {
    if (offer.eligible === false) {
      const count = offer.failedChecks ?? 0;
      items.push(
        item({
          id: `${deal.id}:offer-failed`,
          dealId: deal.id,
          role: "borrower",
          title: "The offer does not meet your limits",
          action: `Review the offer: ${count} check${count === 1 ? "" : "s"} failed`,
          deadline: null,
          severity: 3,
          unknown: false,
        }),
      );
    } else if (offer.eligible === true) {
      items.push(
        item({
          id: `${deal.id}:review-offer`,
          dealId: deal.id,
          role: "borrower",
          title: "Review the offer",
          action: "Open the offer and decide",
          deadline: null,
          severity: 3,
          unknown: false,
        }),
      );
    }
  }

  const bothConfirmed =
    deal.confirmations.borrower === "verified" && deal.confirmations.lender === "verified";
  const notProposed = loan === null || loan.state === "None";
  if (bothConfirmed && notProposed && offer?.terms !== null && offer?.terms !== undefined) {
    items.push(
      item({
        id: `${deal.id}:propose`,
        dealId: deal.id,
        role: "borrower",
        title: "Propose the loan",
        action: "Propose the agreed loan on chain",
        deadline: null,
        severity: 2,
        unknown: false,
      }),
    );
  }

  if (loan === null) return items;

  if (loan.state === "Funded") {
    items.push(
      item({
        id: `${deal.id}:claim`,
        dealId: deal.id,
        role: "borrower",
        title: `Claim your funds before ${timeUntil(loan.terms.claimDeadline, clock)}`,
        action: "Claim the principal",
        deadline: loan.terms.claimDeadline,
        severity: 1,
        unknown: false,
      }),
    );
  }

  if (loan.state === "Active") {
    if (clock.chainNow === null) {
      items.push(unknownItem(deal, "borrower", "the chain clock could not be read"));
    } else {
      const graceEnd = loan.terms.dueDate + loan.terms.graceSeconds;
      const untilDue = loan.terms.dueDate - clock.chainNow;
      if (untilDue > 0n && untilDue <= DUE_SOON) {
        items.push(
          item({
            id: `${deal.id}:due-soon`,
            dealId: deal.id,
            role: "borrower",
            title: `Repayment due in ${timeUntil(loan.terms.dueDate, clock)}`,
            action: "Repay the outstanding amount",
            deadline: loan.terms.dueDate,
            severity: 1,
            unknown: false,
          }),
        );
      } else if (clock.chainNow > loan.terms.dueDate && clock.chainNow <= graceEnd) {
        items.push(
          item({
            id: `${deal.id}:grace`,
            dealId: deal.id,
            role: "borrower",
            title: `Overdue: grace ends in ${timeUntil(graceEnd, clock)}`,
            action: "Repay before the grace window closes",
            deadline: graceEnd,
            severity: 1,
            unknown: false,
          }),
        );
      }
    }
  }

  if (loan.state === "Defaulted") {
    items.push(
      item({
        id: `${deal.id}:defaulted-borrower`,
        dealId: deal.id,
        role: "borrower",
        title: "Defaulted: you can still repay",
        action: "Repay the outstanding amount",
        deadline: null,
        severity: 2,
        unknown: false,
      }),
    );
  }

  if (
    loan.state === "Proposed" &&
    clock.chainNow !== null &&
    clock.chainNow > loan.terms.fundingDeadline
  ) {
    items.push(
      item({
        id: `${deal.id}:funding-passed`,
        dealId: deal.id,
        role: "borrower",
        title: "Funding deadline passed: cancel or expire",
        action: "Cancel or expire the proposal",
        deadline: null,
        severity: 2,
        unknown: false,
      }),
    );
  }

  return items;
}

function lenderItems(deal: Deal, clock: Clock): AttentionItem[] {
  const items: AttentionItem[] = [];
  const negotiation = deal.negotiation;
  const loan = deal.loan;

  if (negotiation !== null && negotiation.direction === "received" && loan === null) {
    items.push(
      item({
        id: `${deal.id}:review-request`,
        dealId: deal.id,
        role: "lender",
        title: "Review the request",
        action: "Open the request and answer it",
        deadline: null,
        severity: 3,
        unknown: false,
      }),
    );
  }

  if (
    negotiation?.offer != null &&
    negotiation.direction === "sent" &&
    deal.confirmations.borrower === "verified" &&
    deal.confirmations.lender !== "verified"
  ) {
    items.push(
      item({
        id: `${deal.id}:confirm`,
        dealId: deal.id,
        role: "lender",
        title: "Confirm the agreement",
        action: "Sign the agreement confirmation",
        deadline: null,
        severity: 2,
        unknown: false,
      }),
    );
  }

  if (loan !== null && loan.state === "Proposed") {
    const funding = loan.terms.fundingDeadline;
    if (deal.termsMatch === false) {
      items.push(
        item({
          id: `${deal.id}:terms-differ`,
          dealId: deal.id,
          role: "lender",
          title: "Terms differ from the signed agreement: do not fund",
          action: "Do not fund; the on-chain terms are not the ones signed",
          deadline: null,
          severity: 1,
          unknown: false,
        }),
      );
    } else if (deal.termsMatch === true) {
      items.push(
        item({
          id: `${deal.id}:fund`,
          dealId: deal.id,
          role: "lender",
          title: `Approve and fund before ${timeUntil(funding, clock)}`,
          action: "Approve the exact amount and fund",
          deadline: funding,
          severity: 1,
          unknown: false,
        }),
      );
    } else {
      items.push(unknownItem(deal, "lender", "the signed terms could not be compared yet"));
    }
  }

  if (loan !== null && loan.state === "Funded") {
    if (clock.chainNow === null) {
      items.push(unknownItem(deal, "lender", "the chain clock could not be read"));
    } else if (clock.chainNow > loan.terms.claimDeadline) {
      items.push(
        item({
          id: `${deal.id}:refund`,
          dealId: deal.id,
          role: "lender",
          title: "Refund available",
          action: "Refund the principal",
          deadline: null,
          severity: 1,
          unknown: false,
        }),
      );
    } else {
      items.push(
        item({
          id: `${deal.id}:await-claim`,
          dealId: deal.id,
          role: "lender",
          title: "Waiting for the borrower to claim",
          action: "Wait until the claim deadline",
          deadline: loan.terms.claimDeadline,
          severity: 5,
          unknown: false,
        }),
      );
    }
  }

  if (loan !== null && loan.withdrawable > 0n) {
    items.push(
      item({
        id: `${deal.id}:withdraw`,
        dealId: deal.id,
        role: "lender",
        title: `Withdraw ${formatTokenAmount(loan.withdrawable, tokenOf(deal))}`,
        action: "Withdraw the credited repayments",
        deadline: null,
        severity: 2,
        unknown: false,
      }),
    );
  }

  if (
    loan !== null &&
    loan.state === "Active" &&
    clock.chainNow !== null &&
    clock.chainNow > loan.terms.dueDate + loan.terms.graceSeconds
  ) {
    items.push(
      item({
        id: `${deal.id}:mark-default`,
        dealId: deal.id,
        role: "lender",
        title: "Mark default available",
        action: "Mark the loan defaulted",
        deadline: null,
        severity: 1,
        unknown: false,
      }),
    );
  }

  return items;
}

function unknownItem(
  deal: Deal,
  role: "borrower" | "lender" | "unknown",
  reason: string,
): AttentionItem {
  return {
    id: `${deal.id}:unknown:${role}`,
    dealId: deal.id,
    role,
    title: "Unknown",
    action: `Cannot tell what to do: ${reason}`,
    deadline: null,
    severity: 0,
    unknown: true,
  };
}

/**
 * Every actionable item for this wallet, sorted by the earliest deadline and
 * then by severity. A deal with a failed read yields one Unknown item.
 */
export function attentionItems(
  deals: readonly Deal[],
  me: string | null,
  now: Clock,
): AttentionItem[] {
  if (normalizedAddress(me) === null) return [];
  const items: AttentionItem[] = [];
  for (const deal of deals) {
    if (deal.unknownReason !== null) {
      items.push(unknownItem(deal, "unknown", deal.unknownReason));
      continue;
    }
    if (deal.role === "neither") continue;
    if (deal.role === "borrower") items.push(...borrowerItems(deal, now));
    if (deal.role === "lender") items.push(...lenderItems(deal, now));
  }

  return items.sort((a, b) => {
    if (a.unknown !== b.unknown) return a.unknown ? 1 : -1;
    if (a.deadline !== null && b.deadline !== null && a.deadline !== b.deadline) {
      return a.deadline < b.deadline ? -1 : 1;
    }
    if (a.deadline !== null && b.deadline === null) return -1;
    if (a.deadline === null && b.deadline !== null) return 1;
    if (a.severity !== b.severity) return a.severity - b.severity;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
