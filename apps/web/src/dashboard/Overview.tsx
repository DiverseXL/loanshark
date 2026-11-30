// Overview: what needs the wallet's action, then the money, then setup, then
// activity and a compact loans table. Every number comes from the chain or the
// relay; a failed read is UNKNOWN with a reason (ADR-0022).

import {
  attentionItems,
  countdown,
  formatTokenAmount,
  kpis,
  viewOf,
  type AttentionItem,
  type Deal,
  type TokenKpi,
} from "@loanshark/dashboard-model";
import type { DeploymentConfig } from "../negotiation/deployment.js";
import { loanHref } from "../router.js";
import type { DealsState } from "./useDeals.js";

export interface SetupProgress {
  readonly walletConnected: boolean;
  readonly guardReady: boolean;
  readonly sealUnlocked: boolean;
  readonly contractsDeployed: boolean;
}

interface OverviewProps {
  readonly state: DealsState;
  readonly me: string | null;
  readonly deployment: DeploymentConfig;
  readonly setup: SetupProgress;
}

const short = (value: string): string =>
  value.length <= 16 ? value : `${value.slice(0, 8)}...${value.slice(-4)}`;

const counterpartyOf = (deal: Deal): string => {
  const terms = deal.loan?.terms;
  if (terms === null || terms === undefined) {
    return deal.negotiation?.borrowerW ?? deal.negotiation?.lenderW ?? "unknown";
  }
  return deal.role === "borrower" ? terms.lender : terms.borrower;
};

function AttentionRow({
  item,
  deal,
}: {
  readonly item: AttentionItem;
  readonly deal: Deal | undefined;
}) {
  const href = deal !== undefined && deal.onChain ? loanHref(deal.id) : "#/requests";
  return (
    <li className={item.unknown ? "attention-item unknown" : "attention-item"}>
      <div className="attention-copy">
        <span className="attention-title">{item.title}</span>
        <span className="attention-action muted">{item.action}</span>
      </div>
      <a className="button" href={href} aria-label={`${item.title}: open`}>
        Open
      </a>
    </li>
  );
}

function KpiGroup({
  title,
  rows,
  emptyText,
  cta,
  chainNow,
}: {
  readonly title: string;
  readonly rows: readonly TokenKpi[];
  readonly emptyText: string;
  readonly cta: { readonly href: string; readonly label: string };
  readonly chainNow: bigint | null;
}) {
  return (
    <section className="card kpi-group" aria-labelledby={`kpi-${title.replace(/\s+/g, "-")}`}>
      <h3 id={`kpi-${title.replace(/\s+/g, "-")}`}>{title}</h3>
      {rows.length === 0 ? (
        <div className="empty-group">
          <p className="muted">{emptyText}</p>
          <a className="button" href={cta.href}>
            {cta.label}
          </a>
        </div>
      ) : (
        <div className="kpi-tokens">
          {rows.map((row) => (
            <div key={row.token.address} className="kpi-token">
              <div className="kpi-token-head">{row.token.label}</div>
              <dl className="kpi-list">
                <div>
                  <dt>Loans counted</dt>
                  <dd>{row.count}</dd>
                </div>
                {title === "Borrowing" ? (
                  <>
                    <div>
                      <dt>Total outstanding</dt>
                      <dd title={`${row.totalOutstanding} base units`}>
                        {formatTokenAmount(row.totalOutstanding, row.token)}
                      </dd>
                    </div>
                    <div>
                      <dt>Next due</dt>
                      <dd>
                        {row.nextDueDate === null
                          ? "none"
                          : (() => {
                              const remaining = countdown(
                                row.nextDueDate,
                                chainNow,
                                Math.floor(Date.now() / 1000),
                              );
                              return remaining.status === "unknown"
                                ? "Unknown (no chain clock)"
                                : `~${remaining.text}`;
                            })()}
                      </dd>
                    </div>
                    <div>
                      <dt>Total repaid</dt>
                      <dd title={`${row.repaidSoFar} base units`}>
                        {formatTokenAmount(row.repaidSoFar, row.token)}
                      </dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt>Principal out</dt>
                      <dd title={`${row.principalOut} base units`}>
                        {formatTokenAmount(row.principalOut, row.token)}
                      </dd>
                    </div>
                    <div>
                      <dt>Interest expected</dt>
                      <dd title={`${row.interestExpected} base units`}>
                        {formatTokenAmount(row.interestExpected, row.token)}
                      </dd>
                    </div>
                    <div>
                      <dt>Repaid so far</dt>
                      <dd title={`${row.repaidSoFar} base units`}>
                        {formatTokenAmount(row.repaidSoFar, row.token)}
                      </dd>
                    </div>
                    <div>
                      <dt>Withdrawable now</dt>
                      <dd title={`${row.withdrawableNow} base units`}>
                        {formatTokenAmount(row.withdrawableNow, row.token)}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SetupCard({ setup }: { readonly setup: SetupProgress }) {
  const items = [
    { done: setup.walletConnected, label: "Wallet connected", href: "#/setup" },
    { done: setup.guardReady, label: "Both chain checks pass", href: "#/diagnostics" },
    { done: setup.sealUnlocked, label: "Seal account unlocked", href: "#/setup" },
    { done: setup.contractsDeployed, label: "Contracts deployed", href: "#/readiness" },
  ];
  if (items.every((item) => item.done)) return null;
  const next = items.find((item) => !item.done);
  return (
    <section className="card setup-progress" aria-labelledby="setup-progress-heading">
      <h2 id="setup-progress-heading">Finish setup</h2>
      <ul className="progress-list">
        {items.map((item) => (
          <li key={item.label} className={item.done ? "done" : "todo"}>
            <span className="progress-mark">{item.done ? "DONE" : "TODO"}</span>
            <a href={item.href}>{item.label}</a>
          </li>
        ))}
      </ul>
      {next !== undefined && (
        <a className="button primary" href={next.href}>
          Next: {next.label}
        </a>
      )}
    </section>
  );
}

function ActivityFeed({ deals }: { readonly deals: readonly Deal[] }) {
  const entries = [...deals]
    .sort((a, b) => {
      const aAt = a.negotiation?.receivedAt ?? "";
      const bAt = b.negotiation?.receivedAt ?? "";
      return aAt < bAt ? 1 : aAt > bAt ? -1 : 0;
    })
    .slice(0, 6);
  if (entries.length === 0) {
    return <p className="muted">Nothing has been read yet.</p>;
  }
  return (
    <ul className="activity-list">
      {entries.map((deal) => (
        <li key={deal.id} className="activity-item">
          <span className="activity-kind">{deal.onChain ? "chain" : "relay"}</span>
          <span className="activity-text">
            {deal.onChain
              ? `Loan ${short(deal.loanId ?? deal.id)} is ${deal.loan?.state ?? "Unknown"}`
              : `Negotiation ${short(deal.requestId ?? deal.id)} from the relay`}
          </span>
          {deal.negotiation?.receivedAt !== undefined && deal.negotiation?.receivedAt !== null && (
            <time className="muted">{deal.negotiation.receivedAt}</time>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Overview({ state, me, deployment, setup }: OverviewProps) {
  const { data, loading, refreshError, stale } = state;

  if (data === null) {
    return (
      <section className="card">
        <p className="reading">{loading ? "Reading the chain..." : "No data has been read yet."}</p>
        {refreshError !== null && (
          <div className="notice bad-notice">
            <strong>UNKNOWN:</strong> {refreshError}
            <button type="button" className="button" onClick={state.refresh}>
              Retry
            </button>
          </div>
        )}
      </section>
    );
  }

  const now = { chainNow: data.chainNow, localNow: Math.floor(Date.now() / 1000) };
  const deals = data.deals;
  const items = attentionItems(deals, me, now);
  const groups = kpis(deals, me);
  const loans = deals.filter((deal) => deal.onChain);

  return (
    <div className="overview">
      {refreshError !== null && (
        <div className={stale ? "notice warn-notice stale-banner" : "notice bad-notice"}>
          <strong>{stale ? "STALE:" : "UNKNOWN:"}</strong> {refreshError}.{" "}
          {stale
            ? "The figures below are the last good read, not current."
            : "No figure below is fresh."}
          <button type="button" className="button" onClick={state.refresh}>
            Retry
          </button>
        </div>
      )}
      {!setup.contractsDeployed && (
        <div className="notice warn-notice">
          <strong>Contracts: not deployed.</strong> Money actions are disabled until an owner
          deploys and records the addresses. <a href="#/readiness">Open Readiness</a>.
        </div>
      )}

      <section className="card attention" aria-labelledby="attention-heading">
        <h2 id="attention-heading">Needs your action</h2>
        {items.length === 0 ? (
          <p className="muted">Nothing needs your action.</p>
        ) : (
          <ul className="attention-list">
            {items.map((entry) => (
              <AttentionRow
                key={entry.id}
                item={entry}
                deal={deals.find((deal) => deal.id === entry.dealId)}
              />
            ))}
          </ul>
        )}
      </section>

      <div className="kpi-grid">
        <KpiGroup
          title="Borrowing"
          rows={groups.borrowing}
          emptyText="You are not borrowing anything yet. A request to a lender is the first step."
          cta={{ href: "#/requests", label: "Create a request" }}
          chainNow={data.chainNow}
        />
        <KpiGroup
          title="Lending"
          rows={groups.lending}
          emptyText="You are not lending anything yet. Requests addressed to you appear under Requests."
          cta={{ href: "#/requests", label: "Open a request" }}
          chainNow={data.chainNow}
        />
      </div>

      <SetupCard setup={setup} />

      <section className="card" aria-labelledby="activity-heading">
        <h2 id="activity-heading">Recent activity</h2>
        <ActivityFeed deals={deals} />
      </section>

      <section className="card" aria-labelledby="loans-heading">
        <h2 id="loans-heading">Your loans</h2>
        {loans.length === 0 ? (
          <p className="muted">
            No on-chain loan was found for this wallet yet. If you expect one, check that the
            deployment block is recorded; discovery never scans from block zero.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Counterparty</th>
                  <th scope="col">Token</th>
                  <th scope="col">Principal</th>
                  <th scope="col">Status</th>
                  <th scope="col">Next deadline</th>
                </tr>
              </thead>
              <tbody>
                {loans.map((deal) => {
                  const view = viewOf(deal, now);
                  const loan = deal.loan;
                  const deadline =
                    loan === null
                      ? null
                      : loan.state === "Funded"
                        ? loan.terms.claimDeadline
                        : loan.state === "Proposed"
                          ? loan.terms.fundingDeadline
                          : loan.state === "Active"
                            ? loan.terms.dueDate
                            : null;
                  return (
                    <tr key={deal.id}>
                      <td>
                        <a href={loanHref(deal.id)} title={counterpartyOf(deal)}>
                          {short(counterpartyOf(deal))}
                        </a>
                      </td>
                      <td>{loan?.token?.label ?? "Unknown"}</td>
                      <td title={loan === null ? undefined : `${loan.principal} base units`}>
                        {loan === null ? "Unknown" : formatTokenAmount(loan.principal, loan.token)}
                      </td>
                      <td>
                        <span className={`chip ${view.chip.tone}`}>{view.chip.label}</span>
                      </td>
                      <td>
                        {deadline === null
                          ? "-"
                          : (() => {
                              const remaining = countdown(deadline, data.chainNow, now.localNow);
                              return remaining.status === "unknown"
                                ? "Unknown"
                                : `~${remaining.text}`;
                            })()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!setup.contractsDeployed && (
        <p className="muted small">
          Discovery is still read-only; nothing on this page sends a transaction.
        </p>
      )}
    </div>
  );
}
