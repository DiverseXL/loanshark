// Loans: the whole book for this wallet, with role tabs, a state filter and a
// search over the loan id and the counterparty. Read-only; the rows open the
// loan detail, where the money actions live behind their own checks.

import { attentionItems } from "@loanshark/dashboard-model";
import { useMemo, useState } from "react";
import { LoanTable, counterpartyOf } from "./LoanTable.js";
import type { DealsState } from "./useDeals.js";

type RoleTab = "all" | "borrowing" | "lending";
type StateFilter = "all" | "needs-action" | "active" | "closed";

const CLOSED = new Set(["Repaid", "Cancelled", "Expired", "Refunded"]);

interface LoansPageProps {
  readonly state: DealsState;
  readonly me: string | null;
}

export function LoansPage({ state, me }: LoansPageProps) {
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
      if (
        filter === "needs-action" &&
        !attention.some((item) => item.dealId === deal.id)
      ) {
        return false;
      }
      if (filter === "active" && deal.loan?.state !== "Active") return false;
      if (filter === "closed" && !CLOSED.has(deal.loan?.state ?? ""))
        return false;
      if (needle === "") return true;
      return (
        (deal.loanId ?? deal.id).toLowerCase().includes(needle) ||
        counterpartyOf(deal).toLowerCase().includes(needle)
      );
    });
  }, [loans, attention, tab, filter, search]);

  return (
    <div className="loans-page">
      {state.data === null ? (
        <section className="card">
          <h2>
            {state.loading
              ? "Reading the chain..."
              : "Nothing has been read yet"}
          </h2>
          {state.refreshError !== null && (
            <div className="notice bad-notice">
              <strong>UNKNOWN:</strong> {state.refreshError}
              <button type="button" className="button" onClick={state.refresh}>
                Retry
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="card" aria-labelledby="loans-heading">
          <h2 id="loans-heading">Your loans</h2>
          {state.refreshError !== null && (
            <div
              className={
                state.stale ? "notice warn-notice" : "notice bad-notice"
              }
            >
              <strong>{state.stale ? "STALE:" : "UNKNOWN:"}</strong>{" "}
              {state.refreshError}
              <button type="button" className="button" onClick={state.refresh}>
                Retry
              </button>
            </div>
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
                onChange={(event) =>
                  setFilter(event.target.value as StateFilter)
                }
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
