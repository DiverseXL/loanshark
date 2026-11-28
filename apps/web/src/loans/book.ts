// The in-memory loan book.
//
// A loan enters the book when the borrower accepts an offer (or the lender sends
// the offer that will be accepted) inside this browser session. It is held in
// React state only: no browser storage, no cookie, no server write. Reloading
// the page forgets the book, and a loan is re-openable with "add a loan by id",
// which reads everything from the contract.

import type { Terms } from "@loanshark/agreement";
import type { TxRecord } from "@loanshark/loan-controller";

export interface BookLoan {
  readonly loanId: string;
  readonly borrowerW: string;
  readonly lenderW: string;
  readonly terms: Terms;
  readonly transactions: readonly TxRecord[];
}

export interface TermsAgreedInput {
  readonly loanId: string;
  readonly terms: Terms;
  readonly borrowerW: string;
  readonly lenderW: string;
}

/** Adds a loan, or replaces the terms of an existing one. Never duplicates. */
export function upsertLoan(book: readonly BookLoan[], input: TermsAgreedInput): BookLoan[] {
  const existing = book.find((entry) => entry.loanId === input.loanId);
  if (existing !== undefined) {
    return book.map((entry) =>
      entry.loanId === input.loanId
        ? { ...entry, terms: input.terms, borrowerW: input.borrowerW, lenderW: input.lenderW }
        : entry,
    );
  }
  return [
    ...book,
    {
      loanId: input.loanId,
      borrowerW: input.borrowerW,
      lenderW: input.lenderW,
      terms: input.terms,
      transactions: [],
    },
  ];
}

/** Appends one transaction attempt to a loan's list. */
export function appendTransaction(
  book: readonly BookLoan[],
  loanId: string,
  tx: TxRecord,
): BookLoan[] {
  return book.map((entry) =>
    entry.loanId === loanId ? { ...entry, transactions: [...entry.transactions, tx] } : entry,
  );
}
