// The loans table, shared by Overview and the Loans page. Rows link to the
// loan detail; a status chip always carries its text, not colour alone.

import {
  countdown,
  formatTokenAmount,
  viewOf,
  type Deal,
} from "@loanshark/dashboard-model";
import { loanHref } from "../router.js";

const short = (value: string): string =>
  value.length <= 16 ? value : `${value.slice(0, 8)}...${value.slice(-4)}`;

export const counterpartyOf = (deal: Deal): string => {
  const terms = deal.loan?.terms;
  if (terms === null || terms === undefined) {
    return (
      deal.negotiation?.borrowerW ?? deal.negotiation?.lenderW ?? "unknown"
    );
  }
  return deal.role === "borrower" ? terms.lender : terms.borrower;
};

export const roleLabel = (deal: Deal): string =>
  deal.role === "borrower"
    ? "Borrower"
    : deal.role === "lender"
      ? "Lender"
      : "Observer";

export const deadlineOf = (deal: Deal): bigint | null => {
  const loan = deal.loan;
  if (loan === null) return null;
  if (loan.state === "Funded") return loan.terms.claimDeadline;
  if (loan.state === "Proposed") return loan.terms.fundingDeadline;
  if (loan.state === "Active") return loan.terms.dueDate;
  return null;
};

export function LoanTable({
  deals,
  chainNow,
  me,
  emptyText,
}: {
  readonly deals: readonly Deal[];
  readonly chainNow: bigint | null;
  readonly me: string | null;
  readonly emptyText?: string;
}) {
  if (me === null) {
    return (
      <p className="overview-empty">
        Connect your QoreX wallet to read your loans.
      </p>
    );
  }
  if (deals.length === 0) {
    return (
      <p className="overview-empty">
        {emptyText ??
          "No on-chain loan was found for this wallet yet. If you expect one, check that the deployment block is recorded; discovery never scans from block zero."}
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
          {deals.map((deal) => {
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
