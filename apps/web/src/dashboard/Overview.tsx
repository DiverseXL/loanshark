// Home (Overview): Simple by default, advanced on demand (Addendum).
//
// When not connected: single rule 5 card, no KPI cards.
// When connected & setup unfinished: "Finish setting up" wizard card only.
// When setup finished: 3 KPI cards, Needs your action, Your loans. No recent activity feed.

import {
  attentionItems,
  formatTokenAmount,
  kpis,
  type AttentionItem,
  type Deal,
  type TokenKpi,
} from "@loanshark/dashboard-model";
import type { SealAccountIdentity } from "@loanshark/seal-account";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { DeploymentConfig } from "../negotiation/deployment.js";
import type { NegotiationDeps } from "../negotiation/session.js";
import { loanHref } from "../router.js";
import { HostedRelayNotice } from "./HostedRelayNotice.js";
import { NotConnectedCard } from "./NotConnectedCard.js";
import { ReadErrorNotice } from "./ReadErrorNotice.js";
import { relayUnavailableOnHostedCopy } from "./hosted.js";
import { SetupWizard } from "./SetupWizard.js";
import type { DealsState } from "./useDeals.js";

export interface SetupProgress {
  readonly walletConnected: boolean;
  readonly guardReady: boolean;
  readonly sealUnlocked: boolean;
  readonly contractsDeployed: boolean;
  readonly isFinished?: boolean;
}

interface OverviewProps {
  readonly state: DealsState;
  readonly me: string | null;
  readonly deployment: DeploymentConfig;
  readonly setup: SetupProgress;
  readonly walletAmount: string | null;
  readonly onConnect?: () => void;
  readonly identity?: SealAccountIdentity | null;
  readonly onIdentityChange?: (identity: SealAccountIdentity | null) => void;
  readonly deps?: NegotiationDeps | null;
  readonly accountMismatch?: boolean;
}

const shortAddress = (address: string): string =>
  address.length <= 16 ? address : `${address.slice(0, 8)}...${address.slice(-4)}`;

function TokenLines({
  rows,
  field,
}: {
  readonly rows: readonly TokenKpi[] | undefined;
  readonly field: "totalOutstanding" | "principalOut";
}) {
  if (!rows || rows.length === 0) return <span className="kpi-value">None</span>;
  const lines = rows
    .map((row) => ({
      key: row.token.address,
      text: formatTokenAmount(row[field], row.token),
      title: `${row[field]} base units of ${row.token.label}`,
    }))
    .filter((line) => line.text !== "");
  if (lines.length === 0) return <span className="kpi-value">None</span>;
  return (
    <>
      {lines.map((line) => (
        <span
          key={line.key}
          className={lines.length > 1 ? "kpi-value multi" : "kpi-value"}
          title={line.title}
        >
          {line.text}
        </span>
      ))}
    </>
  );
}

function KpiCard({
  label,
  children,
  note,
}: {
  readonly label: string;
  readonly children: ReactNode;
  readonly note?: string;
}) {
  return (
    <div className="kpi-card">
      <span className="kpi-label">{label}</span>
      {children}
      {note !== undefined && <span className="kpi-note">{note}</span>}
    </div>
  );
}

function AttentionRow({
  item,
  deal,
}: {
  readonly item: AttentionItem;
  readonly deal: Deal | undefined;
}) {
  const href = deal !== undefined && deal.onChain ? loanHref(deal.id) : "#/loans";
  return (
    <li className={item.unknown ? "attention-item unknown" : "attention-item"}>
      <div className="attention-copy">
        <span className="attention-title">{item.title}</span>
        <span className="attention-action">{item.action}</span>
      </div>
      <a className="button" href={href} aria-label={`${item.action}: open`}>
        Open
      </a>
    </li>
  );
}

export function Overview({
  state,
  me,
  deployment,
  setup,
  walletAmount: _walletAmount,
  onConnect = () => {},
  identity = null,
  onIdentityChange = () => {},
  deps = null,
  accountMismatch = false,
}: OverviewProps) {
  const { data, loading, refreshError, stale, refresh } = state;
  // A hosted copy cannot reach the loopback relay, so it says that rather than
  // a generic read error that suggests the network is at fault.
  const hostedRelay = relayUnavailableOnHostedCopy({ relayNote: data?.relayNote ?? null });
  const [wizardCompleted, setWizardCompleted] = useState(false);

  // Check whether setup is complete
  const isSetupFinished =
    wizardCompleted ||
    setup.isFinished === true ||
    (setup.walletConnected && setup.sealUnlocked && setup.guardReady);

  const deals = data?.deals ?? [];
  const loans = deals.filter((deal) => deal.onChain);
  const now = useMemo(
    () => ({
      chainNow: data?.chainNow ?? null,
      localNow: Math.floor(Date.now() / 1000),
    }),
    [data?.chainNow],
  );

  const attention = useMemo(() => attentionItems(deals, me, now).slice(0, 5), [deals, me, now]);

  const kpiData = useMemo(() => (data === null ? null : kpis(data.deals, me)), [data, me]);

  const activeLoansCount = useMemo(
    () => deals.filter((deal) => deal.onChain && deal.loan?.state === "Active").length,
    [deals],
  );

  // RULE 5: When nobody is connected, show ONLY the single Connect card, no KPI cards
  if (me === null || !setup.walletConnected) {
    return (
      <div className="overview-page">
        <NotConnectedCard onConnect={onConnect} />
      </div>
    );
  }

  // Connected but setup is unfinished: show ONLY the Finish setting up card
  if (!isSetupFinished) {
    return (
      <div className="overview-page">
        <SetupWizard
          walletConnected={setup.walletConnected}
          walletAddress={me}
          accountMismatch={accountMismatch}
          identity={identity}
          onIdentityChange={onIdentityChange}
          onConnect={onConnect}
          deps={deps}
          onSetupComplete={() => setWizardCompleted(true)}
        />
      </div>
    );
  }

  // Setup is finished: show 3 KPI cards, Needs your action, and Your loans
  return (
    <div className="overview-page">
      {/* Three KPI cards only (Rule 7 / Home instructions) */}
      <div className="kpi-row three-kpis">
        <KpiCard label="Active loans">
          <span className="kpi-value">{kpiData === null ? "—" : activeLoansCount}</span>
        </KpiCard>
        <KpiCard label="You owe">
          {kpiData === null ? (
            <span className="kpi-value">—</span>
          ) : (
            <TokenLines rows={kpiData.borrowing} field="totalOutstanding" />
          )}
        </KpiCard>
        <KpiCard label="You have lent">
          {kpiData === null ? (
            <span className="kpi-value">—</span>
          ) : (
            <TokenLines rows={kpiData.lending} field="principalOut" />
          )}
        </KpiCard>
      </div>

      {stale && (
        <p className="banner warn" role="status">
          Last updated recently. Refreshing...
        </p>
      )}

      {/* Contract not deployed notice */}
      {deployment.settlement === null && (
        <div className="notice" role="status">
          Loans are not open yet. Money actions are switched off until the contracts are live.
        </div>
      )}

      {/* Network read error notice, or the hosted-copy relay limitation */}
      {hostedRelay ? (
        <HostedRelayNotice />
      ) : (
        refreshError !== null && (
          <ReadErrorNotice reason={refreshError} onRetry={refresh} busy={loading} />
        )
      )}

      <div className="dash-row">
        {/* Needs your action */}
        <section className="card action-card" aria-labelledby="action-heading">
          <h2 id="action-heading">Needs your action</h2>
          {attention.length === 0 ? (
            <p className="overview-empty">Nothing needs your attention right now.</p>
          ) : (
            <ul className="attention-list">
              {attention.map((item) => {
                const deal = deals.find((d) => d.id === item.dealId);
                return (
                  <AttentionRow key={`${item.dealId}-${item.action}`} item={item} deal={deal} />
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Your loans: maximum 5 rows */}
      <section className="card loans-card" aria-labelledby="your-loans-heading">
        <div className="card-head-row">
          <h2 id="your-loans-heading">Your loans</h2>
          {loans.length > 5 && (
            <a className="link see-all-link" href="#/loans">
              See all loans
            </a>
          )}
        </div>

        {loans.length === 0 ? (
          <div className="no-loans-state">
            <p>You have no loans yet.</p>
            <div className="row">
              <a className="button primary" href="#/loans">
                Start a loan request
              </a>
            </div>
            <p className="muted small">Lenders: your requests will show up here.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="simple-loans-table">
              <thead>
                <tr>
                  <th>Loan</th>
                  <th>You are</th>
                  <th>Counterparty</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loans.slice(0, 5).map((loan) => {
                  const role =
                    loan.role === "borrower"
                      ? "Borrower"
                      : loan.role === "lender"
                        ? "Lender"
                        : "Observer";
                  const counterparty =
                    loan.role === "borrower" ? loan.loan?.terms.lender : loan.loan?.terms.borrower;
                  const token = deployment.tokens.find(
                    (t) =>
                      loan.loan != null &&
                      t.address.toLowerCase() === loan.loan.terms.token.toLowerCase(),
                  );
                  const amount =
                    loan.loan != null && token !== undefined
                      ? formatTokenAmount(loan.loan.terms.principal, token)
                      : "—";

                  return (
                    <tr
                      key={loan.id}
                      onClick={() => {
                        window.location.hash = loanHref(loan.id);
                      }}
                    >
                      <td>
                        <a href={loanHref(loan.id)} className="loan-link">
                          {shortAddress(loan.loanId ?? loan.id)}
                        </a>
                      </td>
                      <td>{role}</td>
                      <td>{counterparty ? shortAddress(counterparty) : "—"}</td>
                      <td>{amount}</td>
                      <td>
                        <span className="status-chip">{loan.loan?.state ?? "Active"}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
