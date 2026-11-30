// Composing Deals from chain loans, relay metadata and opened offers.
//
// A negotiation links to a loan only when the recomputed commitment equals an
// on-chain loan id. Amount and counterparty similarity are never used as a
// link (ADR-0022 decision 2).

import { deriveRole, normalizedAddress } from "./role.js";
import type {
  ChainLoan,
  ConfirmationState,
  Deal,
  Negotiation,
  OpenedOffer,
  RelayItem,
} from "./types.js";

export interface DealEvidence {
  readonly confirmations?: ConfirmationState;
  readonly termsMatch?: boolean | "unknown";
}

const UNKNOWN_CONFIRMATIONS: ConfirmationState = { borrower: "unknown", lender: "unknown" };

function buildNegotiations(items: readonly RelayItem[]): Negotiation[] {
  const groups = new Map<string, RelayItem[]>();
  for (const item of items) {
    const list = groups.get(item.requestId);
    if (list === undefined) groups.set(item.requestId, [item]);
    else list.push(item);
  }

  const negotiations: Negotiation[] = [];
  for (const [requestId, list] of groups) {
    const request = list.find((item) => item.kind === "request");
    const offerItems = list.filter((item) => item.kind === "offer");
    const offerItem = offerItems[0];
    const borrowerW =
      request?.senderW ?? (offerItem !== undefined ? offerItem.recipientW : null);
    const lenderW = request?.recipientW ?? (offerItem !== undefined ? offerItem.senderW : null);
    const direction = offerItem?.direction ?? request?.direction ?? "received";
    const dates = list.map((item) => item.createdAt).sort();
    negotiations.push({
      requestId,
      direction,
      borrowerW,
      lenderW,
      offer: null,
      receivedAt: dates[0] ?? null,
      verified: false,
    });
  }
  return negotiations;
}

/**
 * Merges the three sources into one deal list. A chain loan always appears; a
 * negotiation appears once, linked when its opened offer's recomputed loan id
 * matches an on-chain loan. Nothing is dropped for lack of a link.
 */
export function mergeDeals(
  chainLoans: readonly ChainLoan[],
  relayItems: readonly RelayItem[],
  openedOffers: readonly OpenedOffer[],
  me: string | null,
  evidence: Readonly<Record<string, DealEvidence>> = {},
): Deal[] {
  const loansById = new Map(chainLoans.map((loan) => [loan.loanId.toLowerCase(), loan]));
  const negotiations = buildNegotiations(relayItems);
  const offersByRequest = new Map(openedOffers.map((offer) => [offer.requestId, offer]));

  const deals: Deal[] = [];
  const linkedLoanIds = new Set<string>();

  for (const base of negotiations) {
    const offer = offersByRequest.get(base.requestId) ?? null;
    const negotiation: Negotiation = {
      ...base,
      offer,
      verified: offer?.verified === true,
    };
    const linked =
      offer?.loanId !== null && offer?.loanId !== undefined
        ? loansById.get(offer.loanId.toLowerCase())
        : undefined;

    if (linked !== undefined && negotiation.offer !== null) {
      linkedLoanIds.add(linked.loanId.toLowerCase());
      const dealEvidence = evidence[linked.loanId] ?? {};
      deals.push({
        id: linked.loanId,
        requestId: base.requestId,
        loanId: linked.loanId,
        onChain: true,
        role: deriveRole(me, linked.terms),
        loan: linked,
        negotiation,
        confirmations: dealEvidence.confirmations ?? UNKNOWN_CONFIRMATIONS,
        termsMatch: dealEvidence.termsMatch ?? "unknown",
        latestBlockTime: linked.latestBlockTime,
        unknownReason: null,
      });
      continue;
    }

    // Unlinked: a negotiation, with its own role if the offer names both sides.
    const terms =
      negotiation.offer?.terms !== null && negotiation.offer?.terms !== undefined
        ? negotiation.offer.terms
        : negotiation.borrowerW !== null && negotiation.lenderW !== null
          ? { borrower: negotiation.borrowerW, lender: negotiation.lenderW }
          : null;
    deals.push({
      id: base.requestId,
      requestId: base.requestId,
      loanId: null,
      onChain: false,
      role: deriveRole(me, terms),
      loan: null,
      negotiation,
      confirmations: UNKNOWN_CONFIRMATIONS,
      termsMatch: "unknown",
      latestBlockTime: null,
      unknownReason: null,
    });
  }

  for (const loan of chainLoans) {
    if (linkedLoanIds.has(loan.loanId.toLowerCase())) continue;
    const dealEvidence = evidence[loan.loanId] ?? {};
    deals.push({
      id: loan.loanId,
      requestId: null,
      loanId: loan.loanId,
      onChain: true,
      role: deriveRole(me, loan.terms),
      loan,
      negotiation: null,
      confirmations: dealEvidence.confirmations ?? UNKNOWN_CONFIRMATIONS,
      termsMatch: dealEvidence.termsMatch ?? "unknown",
      latestBlockTime: loan.latestBlockTime,
      unknownReason: null,
    });
  }

  // Stable order: on-chain loans with the nearest due date first, then
  // negotiations by creation time, then by id, so the list never jumps around.
  return deals.sort((a, b) => {
    const aDue = a.loan?.terms.dueDate ?? null;
    const bDue = b.loan?.terms.dueDate ?? null;
    if (aDue !== null && bDue !== null && aDue !== bDue) return aDue < bDue ? -1 : 1;
    if (aDue !== null && bDue === null) return -1;
    if (aDue === null && bDue !== null) return 1;
    const aAt = a.negotiation?.receivedAt ?? "";
    const bAt = b.negotiation?.receivedAt ?? "";
    if (aAt !== bAt) return aAt < bAt ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** True when `me` is a party to the deal's on-chain loan, by decoded bytes. */
export function isParty(deal: Deal, me: string | null): boolean {
  if (deal.loan === null) return deal.role !== "neither";
  return normalizedAddress(me) !== null && deal.role !== "neither";
}
