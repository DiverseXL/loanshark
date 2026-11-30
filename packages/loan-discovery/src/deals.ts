// Composing the dashboard's Deals from discovery and the relay.
//
// A chain failure is surfaced as UNKNOWN, and whatever the relay returned is
// still shown as negotiations. A relay failure is reported as a note; it does
// not hide the chain loans.

import { mergeDeals, type Deal, type RelayItem } from "@loanshark/dashboard-model";
import { discoverLoans, readChainNow } from "./discover.js";
import type { LoadDealsInput, LoadDealsResult, RelayMetadata } from "./types.js";

function toRelayItem(item: RelayMetadata, direction: "received" | "sent"): RelayItem {
  return {
    id: item.id,
    kind: item.kind,
    requestId: item.loanRef,
    senderW: item.senderW,
    recipientW: item.recipientW,
    createdAt: item.createdAt,
    direction,
  };
}

function unknownDeal(loanId: string, reason: string): Deal {
  return {
    id: loanId,
    requestId: null,
    loanId,
    onChain: true,
    role: "neither",
    loan: null,
    negotiation: null,
    confirmations: { borrower: "unknown", lender: "unknown" },
    termsMatch: "unknown",
    latestBlockTime: null,
    unknownReason: reason,
  };
}

export async function loadDeals(input: LoadDealsInput): Promise<LoadDealsResult> {
  const { me, config, deps } = input;
  const walletW =
    input.walletW ?? (me !== null && me.startsWith("qor1") ? me : null);

  // Relay first: a negotiation is useful even when the chain cannot be read.
  let relayItems: RelayItem[] = [];
  let relayNote: string | null = null;
  if (deps.relay === null || deps.relay === undefined) {
    relayNote = "no relay session: negotiations are not shown";
  } else if (walletW === null) {
    relayNote = "no qor1 wallet address: the relay cannot be queried";
  } else {
    const [inbox, outbox] = await Promise.all([
      deps.relay.getInbox(walletW),
      deps.relay.getOutbox(walletW),
    ]);
    if (!inbox.ok) {
      relayNote = `relay inbox UNKNOWN: ${inbox.message}`;
    }
    if (!outbox.ok) {
      relayNote = `${relayNote === null ? "" : `${relayNote}; `}relay outbox UNKNOWN: ${outbox.message}`;
    }
    const seen = new Set<string>();
    const collected: RelayItem[] = [];
    if (inbox.ok) {
      for (const item of inbox.value) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        collected.push(toRelayItem(item, "received"));
      }
    }
    if (outbox.ok) {
      for (const item of outbox.value) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        collected.push(toRelayItem(item, "sent"));
      }
    }
    relayItems = collected;
  }

  const chainNow = await readChainNow(deps);
  const openedOffers = input.openedOffers ?? [];
  const evidence = input.evidence ?? {};

  const discovery = await discoverLoans(me, config, deps);
  if (discovery.status === "unknown") {
    // Show the negotiations; never claim the chain was read.
    const deals = mergeDeals([], relayItems, openedOffers, me, evidence);
    return {
      status: "unknown",
      code: discovery.code,
      reason: discovery.reason,
      deals,
      chainNow,
      range: null,
      relayNote,
    };
  }

  const chainLoans = discovery.loans
    .filter((entry): entry is Extract<typeof entry, { status: "ok" }> => entry.status === "ok")
    .map((entry) => entry.loan);
  const deals = mergeDeals(chainLoans, relayItems, openedOffers, me, evidence);
  for (const entry of discovery.loans) {
    if (entry.status === "unknown") {
      deals.push(unknownDeal(entry.loanId, entry.reason));
    }
  }

  return {
    status: "ok",
    reason: null,
    deals,
    chainNow,
    range: discovery.range,
    relayNote,
  };
}
