// Loans: the whole book for this wallet, with Requests as a tab of the same
// page (Step 14c, Task 1), role tabs, a state filter and a search over the loan
// id and the counterparty. Read-only; the rows open the loan detail, where the
// money actions live behind their own checks.
//
// The tab is a pair of links, not a nested <nav>: the shell owns the only
// navigation landmark on every route. The #/requests route still works and
// renders this page with the Requests tab selected.

import { attentionItems } from "@loanshark/dashboard-model";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { LoanTable, counterpartyOf } from "./LoanTable.js";
import { NotConnectedCard } from "./NotConnectedCard.js";
import { ReadErrorNotice } from "./ReadErrorNotice.js";
import type { DealsState } from "./useDeals.js";

type RoleTab = "all" | "borrowing" | "lending";
type StateFilter = "all" | "needs-action" | "active" | "closed";
type PageView = "loans" | "requests";

const CLOSED = new Set(["Repaid", "Cancelled", "Expired", "Refunded"]);

interface LoansPageProps {
  readonly state: DealsState;
  readonly me: string | null;
  /** Which tab is open; the #/requests route selects "requests". */
  readonly view?: PageView;
  readonly onConnect?: () => void;
  /** The Requests tab's content, rendered only when that tab is open. */
  readonly requestsView?: ReactNode;
}

export function LoansPage({
  state,
  me,
  view = "loans",
  onConnect = () => {},
  requestsView = null,
}: LoansPageProps) {
  const [tab, setTab] = useState<RoleTab>("all");
  const [filter, setFilter] = useState<StateFilter>("all");
  const [search, setSearch] = useState("");

  const deals = state.data?.deals ?? [];
  const loans = deals.filter((deal) => deal.onChain);
  const now = {
    chainNow: state.data?.chainNow ?? null,
    localNow: Math.floor(Date.now() / 1000),
  };
  const attention = attentionItems(deals, me, now);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return loans.filter((deal) => {
      if (tab === "borrowing" && deal.role !== "borrower") return false;
      if (tab === "lending" && deal.role !== "lender") return false;
      if (filter === "needs-action" && !attention.some((item) => item.dealId === deal.id)) {
        return false;
      }
      if (filter === "active" && deal.loan?.state !== "Active") return false;
      if (filter === "closed" && !CLOSED.has(deal.loan?.state ?? "")) return false;
      if (needle === "") return true;
      return (
        (deal.loanId ?? deal.id).toLowerCase().includes(needle) ||
        counterpartyOf(deal).toLowerCase().includes(needle)
      );
    });
  }, [loans, attention, tab, filter, search]);

  // Rule 5: a disconnected wallet sees one card and nothing else.
  if (me === null) {
    return (
      <div className="loans-page">
        <NotConnectedCard onConnect={onConnect} />
      </div>
    );
  }

  return (
    <div className="loans-page">
      <div className="tab-row page-tabs">
        <a
          href="#/loans"
          className={view === "loans" ? "tab page-tab active" : "tab page-tab"}
          aria-current={view === "loans" ? "page" : undefined}
        >
          Loans
        </a>
        <a
          href="#/requests"
          className={view === "requests" ? "tab page-tab active" : "tab page-tab"}
          aria-current={view === "requests" ? "page" : undefined}
        >
          Requests
        </a>
      </div>

      {view === "requests" ? (
        requestsView
      ) : state.data === null ? (
        <section className="card">
          <h2>{state.loading ? "Reading the chain..." : "The book has not been read yet"}</h2>
          {state.refreshError !== null && (
            <ReadErrorNotice
              reason={state.refreshError}
              onRetry={state.refresh}
              busy={state.loading}
            />
          )}
        </section>
      ) : (
        <section className="card" aria-labelledby="loans-heading">
          <h2 id="loans-heading">Your loans</h2>
          {state.refreshError !== null && (
            <ReadErrorNotice
              reason={state.refreshError}
              onRetry={state.refresh}
              busy={state.loading}
            />
          )}
          <div className="tab-row" role="tablist" aria-label="Role">
            {(
              [
                ["all", "All"],
                ["borrowing", "Borrowing"],
                ["lending", "Lending"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className="tab"
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="toolbar">
            <label className="filters">
              <span className="kpi-label">Filter</span>
              <select
                aria-label="Loan state"
                value={filter}
                onChange={(event) => setFilter(event.target.value as StateFilter)}
              >
                <option value="all">All states</option>
                <option value="needs-action">Needs action</option>
                <option value="active">Active</option>
                <option value="closed">Closed</option>
              </select>
            </label>
            <label className="filters">
              <span className="kpi-label">Search</span>
              <input
                className="search-field"
                type="search"
                aria-label="Search by loan id or counterparty"
                placeholder="Loan id or counterparty"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>
          <LoanTable
            deals={visible}
            chainNow={state.data.chainNow}
            me={me}
            emptyText={
              loans.length === 0
                ? "No on-chain loan was found for this wallet yet."
                : "No loan matches this tab, filter and search."
            }
          />
        </section>
      )}
    </div>
  );
}
