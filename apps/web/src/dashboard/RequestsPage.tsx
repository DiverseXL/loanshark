// Requests: the negotiations that are not yet an on-chain loan. The existing
// borrower and lender forms are reused; this page adds the list and the
// received/sent split, not a second form (ADR-0022).

import type { Deal } from "@loanshark/dashboard-model";
import type { RequestPayload } from "@loanshark/negotiation";
import { useState } from "react";
import { BorrowerArea } from "../negotiation/BorrowerArea.js";
import type { DeploymentConfig } from "../negotiation/deployment.js";
import { LenderArea } from "../negotiation/LenderArea.js";
import type { NegotiationDeps } from "../negotiation/session.js";
import { HostedRelayNotice } from "./HostedRelayNotice.js";
import { relayUnavailableOnHostedCopy } from "./hosted.js";
import { ReadErrorNotice } from "./ReadErrorNotice.js";
import type { DealsState } from "./useDeals.js";

interface RequestsPageProps {
  readonly state: DealsState;
  readonly deps: NegotiationDeps | null;
  readonly deployment: DeploymentConfig;
  readonly walletAddress: string | null;
  readonly walletEvm: `0x${string}` | null;
  readonly sentRequests: readonly RequestPayload[];
  readonly onRequestSent: (request: RequestPayload) => void;
}

const short = (value: string): string =>
  value.length <= 16 ? value : `${value.slice(0, 8)}...${value.slice(-4)}`;

function NegotiationRow({ deal, onOpen }: { readonly deal: Deal; readonly onOpen: () => void }) {
  const negotiation = deal.negotiation;
  const offer = negotiation?.offer ?? null;
  const state =
    offer === null ? "Request only" : offer.verified ? "Offer verified" : "Offer not opened";
  const action =
    offer === null
      ? "Open the forms"
      : offer.eligible === false
        ? "Review the checks"
        : "Review the offer";
  return (
    <li className="request-row">
      <div>
        <code title={deal.requestId ?? deal.id}>{short(deal.requestId ?? deal.id)}</code>
        <div className="muted small">
          {negotiation?.direction === "sent" ? "Sent" : "Received"} - {state}
          {offer !== null && offer.eligible === false
            ? ` - ${offer.failedChecks ?? 0} check(s) failed`
            : ""}
        </div>
      </div>
      <button type="button" className="button" onClick={onOpen}>
        {action}
      </button>
    </li>
  );
}

export function RequestsPage({
  state,
  deps,
  deployment,
  walletAddress,
  walletEvm,
  sentRequests,
  onRequestSent,
}: RequestsPageProps) {
  const [panel, setPanel] = useState<"none" | "new" | "inbox">("none");
  const deals = state.data?.deals ?? [];
  // A hosted copy cannot reach the loopback relay, so say so instead of
  // showing a read failure that suggests the network is at fault.
  const hostedRelay = relayUnavailableOnHostedCopy({
    relayNote: state.data?.relayNote ?? null,
  });
  const negotiations = deals.filter((deal) => !deal.onChain);
  const received = negotiations.filter((deal) => deal.negotiation?.direction === "received");
  const sent = negotiations.filter((deal) => deal.negotiation?.direction === "sent");

  return (
    <div className="requests-page">
      <div className="row">
        <button
          type="button"
          className="button primary"
          onClick={() => setPanel(panel === "new" ? "none" : "new")}
        >
          New request
        </button>
        <button
          type="button"
          className="button"
          onClick={() => setPanel(panel === "inbox" ? "none" : "inbox")}
        >
          Borrower / lender forms
        </button>
      </div>

      {panel === "new" && (
        <aside className="card side-panel" aria-label="New request">
          <div className="side-panel-head">
            <h2>New request</h2>
            <button type="button" className="link" onClick={() => setPanel("none")}>
              Close
            </button>
          </div>
          <BorrowerArea
            deps={deps}
            deployment={deployment}
            tokens={deployment.tokens}
            walletAddress={walletAddress}
            sentRequests={sentRequests}
            onRequestSent={onRequestSent}
          />
        </aside>
      )}

      {panel === "inbox" && (
        <aside className="card side-panel" aria-label="Borrower and lender forms">
          <div className="side-panel-head">
            <h2>Borrower and lender forms</h2>
            <button type="button" className="link" onClick={() => setPanel("none")}>
              Close
            </button>
          </div>
          <BorrowerArea
            deps={deps}
            deployment={deployment}
            tokens={deployment.tokens}
            walletAddress={walletAddress}
            sentRequests={sentRequests}
            onRequestSent={onRequestSent}
          />
          <LenderArea
            deps={deps}
            deployment={deployment}
            tokens={deployment.tokens}
            walletAddress={walletAddress}
            walletEvm={walletEvm}
          />
        </aside>
      )}

      {state.data === null ? (
        <p className="reading">
          {state.loading ? "Reading the relay..." : "The relay has not been read yet."}
        </p>
      ) : (
        <>
          {hostedRelay ? (
            <HostedRelayNotice />
          ) : (
            state.refreshError !== null && (
              <ReadErrorNotice
                reason={state.refreshError}
                onRetry={state.refresh}
                busy={state.loading}
              />
            )
          )}
          <section className="card" aria-labelledby="received-heading">
            <h2 id="received-heading">Received</h2>
            {received.length === 0 ? (
              <p className="muted">No request has been listed for this wallet.</p>
            ) : (
              <ul className="request-list">
                {received.map((deal) => (
                  <NegotiationRow key={deal.id} deal={deal} onOpen={() => setPanel("inbox")} />
                ))}
              </ul>
            )}
          </section>
          <section className="card" aria-labelledby="sent-heading">
            <h2 id="sent-heading">Sent</h2>
            {sent.length === 0 ? (
              <p className="muted">This wallet has sent no request or offer through the relay.</p>
            ) : (
              <ul className="request-list">
                {sent.map((deal) => (
                  <NegotiationRow key={deal.id} deal={deal} onOpen={() => setPanel("inbox")} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
