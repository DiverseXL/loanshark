// Overview: four KPI cards, what needs the wallet's action, the setup steps,
// the loans table and recent activity. Every figure comes from the chain or the
// verified relay; a failed read is UNKNOWN with a reason (ADR-0022).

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
import type { ReactNode } from "react";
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
  /** The native QOR figure the shell read, or null when it is unknown. */
  readonly walletAmount: string | null;
}

const short = (value: string): string =>
  value.length <= 16 ? value : `${value.slice(0, 8)}...${value.slice(-4)}`;

const counterpartyOf = (deal: Deal): string => {
  const terms = deal.loan?.terms;
  if (terms === null || terms === undefined) {
    return (
      deal.negotiation?.borrowerW ?? deal.negotiation?.lenderW ?? "unknown"
    );
  }
  return deal.role === "borrower" ? terms.lender : terms.borrower;
};

const roleLabel = (deal: Deal): string =>
  deal.role === "borrower"
    ? "Borrower"
    : deal.role === "lender"
      ? "Lender"
      : "Observer";

const deadlineOf = (deal: Deal): bigint | null => {
  const loan = deal.loan;
  if (loan === null) return null;
  if (loan.state === "Funded") return loan.terms.claimDeadline;
  if (loan.state === "Proposed") return loan.terms.fundingDeadline;
  if (loan.state === "Active") return loan.terms.dueDate;
  return null;
};

function TokenLines({
  rows,
  field,
}: {
  readonly rows: readonly TokenKpi[];
  readonly field: "totalOutstanding" | "principalOut";
}) {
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
  const href =
    deal !== undefined && deal.onChain ? loanHref(deal.id) : "#/requests";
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

function GetStarted({ setup }: { readonly setup: SetupProgress }) {
  const steps = [
    {
      done: setup.walletConnected,
      label: "Connect your QoreX wallet",
      href: "#/setup",
    },
    {
      done: setup.sealUnlocked,
      label: "Create your seal account, the key that opens private messages",
      href: "#/setup",
    },
    {
      done: setup.walletConnected && setup.guardReady,
      label: "Send a request or open one you received",
      href: "#/requests",
    },
  ];
  return (
    <section className="card" aria-labelledby="get-started-heading">
      <h2 id="get-started-heading">Get started</h2>
      <ol className="steps">
        {steps.map((step) => (
          <li key={step.label} className={step.done ? "done" : undefined}>
            <a href={step.href}>{step.label}</a>
          </li>
        ))}
      </ol>
    </section>
  );
}

function NextDeadlines({
  deals,
  chainNow,
}: {
  readonly deals: readonly Deal[];
  readonly chainNow: bigint | null;
}) {
  const upcoming = deals
    .filter((deal) => deal.onChain && deadlineOf(deal) !== null)
    .sort((a, b) => {
      const left = deadlineOf(a) ?? 0n;
      const right = deadlineOf(b) ?? 0n;
      return left < right ? -1 : left > right ? 1 : 0;
    })
    .slice(0, 4);
  return (
    <section className="card" aria-labelledby="deadlines-heading">
      <h2 id="deadlines-heading">Next deadlines</h2>
      {upcoming.length === 0 ? (
        <p className="overview-empty">No loan has an upcoming deadline.</p>
      ) : (
        <ul className="attention-list">
          {upcoming.map((deal) => {
            const deadline = deadlineOf(deal);
            const remaining =
              deadline === null
                ? null
                : countdown(deadline, chainNow, Math.floor(Date.now() / 1000));
            return (
              <li key={deal.id} className="attention-item">
                <div className="attention-copy">
                  <a className="attention-title" href={loanHref(deal.id)}>
                    {short(deal.loanId ?? deal.id)}
                  </a>
                  <span className="attention-action">{roleLabel(deal)}</span>
                </div>
                <span className="kpi-note">
                  {remaining === null || remaining.status === "unknown"
                    ? "Unknown"
                    : `~${remaining.text}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ActivityFeed({ deals }: { readonly deals: readonly Deal[] }) {
  const entries = deals
    .map((deal) => {
      const chainAt =
        deal.latestBlockTime === null ? 0 : Number(deal.latestBlockTime);
      const relayAt =
        deal.negotiation?.receivedAt === null ||
        deal.negotiation?.receivedAt === undefined
          ? 0
          : Math.floor(Date.parse(deal.negotiation.receivedAt) / 1000) || 0;
      return {
        deal,
        at: deal.onChain ? chainAt : relayAt,
        kind: deal.onChain ? "chain" : "relay",
        text: deal.onChain
          ? `Loan ${short(deal.loanId ?? deal.id)} is ${deal.loan?.state ?? "Unknown"}`
          : `Negotiation ${short(deal.requestId ?? deal.id)} ${
              deal.negotiation?.direction === "sent" ? "sent" : "received"
            }`,
      };
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);
  if (entries.length === 0) {
    return (
      <p className="overview-empty">
        No activity has been read yet. Chain events and verified relay records
        appear here.
      </p>
    );
  }
  return (
    <ul className="activity-list">
      {entries.map((entry) => (
        <li key={entry.deal.id} className="activity-item">
          <span className="kpi-label">{entry.kind}</span>
          <span>{entry.text}</span>
        </li>
      ))}
    </ul>
  );
}

function LoansTable({
  deals,
  chainNow,
  me,
}: {
  readonly deals: readonly Deal[];
  readonly chainNow: bigint | null;
  readonly me: string | null;
}) {
  const loans = deals.filter((deal) => deal.onChain);
  if (me === null) {
    return (
      <p className="overview-empty">
        Connect your QoreX wallet to read your loans.
      </p>
    );
  }
  if (loans.length === 0) {
    return (
      <p className="overview-empty">
        No on-chain loan was found for this wallet yet. If you expect one, check
        that the deployment block is recorded; discovery never scans from block
        zero.
      </p>
    );
  }
  const localNow = Math.floor(Date.now() / 1000);
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Loan</th>
            <th scope="col">Your role</th>
            <th scope="col">Counterparty</th>
            <th scope="col">Amount</th>
            <th scope="col">Status</th>
            <th scope="col">Next date</th>
          </tr>
        </thead>
        <tbody>
          {loans.map((deal) => {
            const view = viewOf(deal, { chainNow, localNow });
            const loan = deal.loan;
            const deadline = deadlineOf(deal);
            const remaining =
              deadline === null
                ? null
                : countdown(deadline, chainNow, localNow);
            return (
              <tr key={deal.id}>
                <td>
                  <a href={loanHref(deal.id)} title={deal.loanId ?? deal.id}>
                    {short(deal.loanId ?? deal.id)}
                  </a>
                </td>
                <td>{roleLabel(deal)}</td>
                <td title={counterpartyOf(deal)}>
                  {short(counterpartyOf(deal))}
                </td>
                <td
                  className="amount"
                  title={
                    loan === null ? undefined : `${loan.principal} base units`
                  }
                >
                  {loan === null
                    ? "Unknown"
                    : formatTokenAmount(loan.principal, loan.token)}
                </td>
                <td>
                  <span className={`chip ${view.chip.tone}`}>
                    {view.chip.label}
                  </span>
                </td>
                <td>
                  {deadline === null
                    ? "-"
                    : remaining === null || remaining.status === "unknown"
                      ? "Unknown"
                      : `~${remaining.text}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Overview({
  state,
  me,
  deployment,
  setup,
  walletAmount,
}: OverviewProps) {
  const { data, loading, refreshError, stale } = state;

  if (data === null) {
    return (
      <div className="overview">
        <div className="kpi-row">
          <KpiCard label="Active loans">
            <span className="kpi-value">Unknown</span>
          </KpiCard>
          <KpiCard label="You owe">
            <span className="kpi-value">Unknown</span>
          </KpiCard>
          <KpiCard label="You have lent">
            <span className="kpi-value">Unknown</span>
          </KpiCard>
          <KpiCard label="Wallet">
            <span className="kpi-value">
              {me === null ? "Connect wallet" : "Unknown"}
            </span>
          </KpiCard>
        </div>
        <section className="card" aria-labelledby="reading-heading">
          <h2 id="reading-heading">
            {loading ? "Reading the chain..." : "Nothing has been read yet"}
          </h2>
          {refreshError !== null && (
            <div className="notice bad-notice">
              <strong>UNKNOWN:</strong> {refreshError}
              <button type="button" className="button" onClick={state.refresh}>
                Retry
              </button>
            </div>
          )}
        </section>
        <GetStarted setup={setup} />
      </div>
    );
  }

  const now = {
    chainNow: data.chainNow,
    localNow: Math.floor(Date.now() / 1000),
  };
  const deals = data.deals;
  const items = attentionItems(deals, me, now);
  const groups = kpis(deals, me);
  const activeLoans = deals.filter(
    (deal) =>
      deal.onChain && deal.loan !== null && deal.loan.state === "Active",
  ).length;
  const setupComplete =
    setup.walletConnected &&
    setup.guardReady &&
    setup.sealUnlocked &&
    setup.contractsDeployed;

  return (
    <div className="overview">
      {refreshError !== null && (
        <div
          className={
            stale ? "notice warn-notice stale-banner" : "notice bad-notice"
          }
        >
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
          <strong>Contracts: not deployed.</strong> Contracts are not deployed
          yet. Money actions stay off until they are.{" "}
          <a href="#/readiness">Open Readiness</a>.
        </div>
      )}

      <div className="kpi-row">
        <KpiCard label="Active loans">
          <span className="kpi-value">{activeLoans}</span>
        </KpiCard>
        <KpiCard label="You owe">
          <TokenLines rows={groups.borrowing} field="totalOutstanding" />
        </KpiCard>
        <KpiCard label="You have lent">
          <TokenLines rows={groups.lending} field="principalOut" />
        </KpiCard>
        <KpiCard label="Wallet">
          {me === null ? (
            <a className="kpi-value" href="#/setup">
              Connect wallet
            </a>
          ) : walletAmount === null ? (
            <span
              className="kpi-value"
              title="The native balance could not be read."
            >
              Unknown
            </span>
          ) : (
            <span className="kpi-value">{`${walletAmount} QOR`}</span>
          )}
        </KpiCard>
      </div>

      <div className="overview-grid">
        <section className="card" aria-labelledby="attention-heading">
          <h2 id="attention-heading">Needs your action</h2>
          {items.length === 0 ? (
            <p className="overview-empty">
              Nothing needs your action. New requests and offers will appear
              here.
            </p>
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
        {setupComplete ? (
          <NextDeadlines deals={deals} chainNow={data.chainNow} />
        ) : (
          <GetStarted setup={setup} />
        )}
      </div>

      <section className="card" aria-labelledby="loans-heading">
        <h2 id="loans-heading">Your loans</h2>
        <LoansTable deals={deals} chainNow={data.chainNow} me={me} />
      </section>

      <section className="card" aria-labelledby="activity-heading">
        <h2 id="activity-heading">Recent activity</h2>
        <ActivityFeed deals={deals} />
      </section>

      {!setup.contractsDeployed && (
        <p className="kpi-note">
          Discovery is still read-only; nothing on this page sends a
          transaction.
        </p>
      )}
    </div>
  );
}
