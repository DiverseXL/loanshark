// Per-role, per-token KPIs. Amounts of different tokens are never summed.
//
// A token bucket exists for every token the wallet's loans use. A loan whose
// token is not in the allowlist still counts, under an "Unknown token" label
// with zero decimals, so its base units are shown rather than hidden.

import type { Deal, Kpis, LoanState, TokenInfo, TokenKpi } from "./types.js";

const MONEY_OUT: ReadonlySet<LoanState> = new Set(["Funded", "Active", "Defaulted"]);
const ACTIVE: ReadonlySet<LoanState> = new Set(["Active"]);

const UNKNOWN_TOKEN: TokenInfo = {
  label: "Unknown token",
  address: "unknown-token",
  decimals: 0,
};

interface Bucket {
  token: TokenInfo;
  count: number;
  totalOutstanding: bigint;
  principalOut: bigint;
  interestExpected: bigint;
  repaidSoFar: bigint;
  withdrawableNow: bigint;
  nextDueDate: bigint | null;
}

const bucketFor = (map: Map<string, Bucket>, token: TokenInfo | null): Bucket => {
  const key = token?.address.toLowerCase() ?? UNKNOWN_TOKEN.address;
  const existing = map.get(key);
  if (existing !== undefined) return existing;
  const created: Bucket = {
    token: token ?? UNKNOWN_TOKEN,
    count: 0,
    totalOutstanding: 0n,
    principalOut: 0n,
    interestExpected: 0n,
    repaidSoFar: 0n,
    withdrawableNow: 0n,
    nextDueDate: null,
  };
  map.set(key, created);
  return created;
};

const finish = (map: Map<string, Bucket>): TokenKpi[] =>
  [...map.values()]
    .sort((a, b) => (a.token.label < b.token.label ? -1 : a.token.label > b.token.label ? 1 : 0))
    .map((bucket) => ({
      token: bucket.token,
      count: bucket.count,
      totalOutstanding: bucket.totalOutstanding,
      principalOut: bucket.principalOut,
      interestExpected: bucket.interestExpected,
      repaidSoFar: bucket.repaidSoFar,
      withdrawableNow: bucket.withdrawableNow,
      nextDueDate: bucket.nextDueDate,
    }));

/**
 * The borrowing and lending summary groups. Only deals with an on-chain loan
 * contribute money; a negotiation has no amounts to sum.
 */
export function kpis(deals: readonly Deal[], _me: string | null): Kpis {
  const borrowing = new Map<string, Bucket>();
  const lending = new Map<string, Bucket>();

  for (const deal of deals) {
    const loan = deal.loan;
    if (loan === null) continue;

    if (deal.role === "borrower") {
      const bucket = bucketFor(borrowing, loan.token);
      if (ACTIVE.has(loan.state)) {
        bucket.count += 1;
        bucket.totalOutstanding += loan.outstanding;
        if (bucket.nextDueDate === null || loan.terms.dueDate < bucket.nextDueDate) {
          bucket.nextDueDate = loan.terms.dueDate;
        }
      }
      bucket.repaidSoFar += loan.repaid;
    }

    if (deal.role === "lender") {
      const bucket = bucketFor(lending, loan.token);
      if (MONEY_OUT.has(loan.state)) {
        bucket.count += 1;
        bucket.principalOut += loan.principal;
        bucket.interestExpected += loan.totalDue - loan.principal;
      }
      bucket.repaidSoFar += loan.repaid;
      bucket.withdrawableNow += loan.withdrawable;
    }
  }

  return { borrowing: finish(borrowing), lending: finish(lending) };
}
