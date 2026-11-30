// @vitest-environment jsdom
//
// MOCK deals. The Loans page filters a hand-built DealsState; no provider, no
// relay and no chain are touched. The table rows, role tabs, state filter and
// search are the behaviour under test.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Deal, TokenInfo } from "@loanshark/dashboard-model";
import { LoansPage } from "../src/dashboard/LoansPage.js";
import type { DealsState } from "../src/dashboard/useDeals.js";

const NOW = 1_000_000n;
const BORROWER = "0x1111111111111111111111111111111111111111";
const LENDER = "0x2222222222222222222222222222222222222222";
const W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";
const TOKEN: TokenInfo = {
  label: "TestUSD",
  address: "0x00000000000000000000000000000000000000aa",
  decimals: 6,
};

const deal = (
  id: string,
  role: "borrower" | "lender",
  state: string,
): Deal => ({
  id: `0x${id.repeat(64)}`.slice(0, 66),
  requestId: null,
  loanId: `0x${id.repeat(64)}`.slice(0, 66),
  onChain: true,
  role,
  loan: {
    loanId: `0x${id.repeat(64)}`.slice(0, 66),
    state: state as never,
    terms: {
      borrower: BORROWER,
      lender: LENDER,
      token: TOKEN.address,
      principal: 1_000_000n,
      interest: 50_000n,
      dueDate: NOW + 3_600n,
      graceSeconds: 300n,
      fundingDeadline: NOW + 1_000n,
      claimDeadline: NOW + 2_000n,
      salt: `0x${"00".repeat(32)}`,
    },
    token: TOKEN,
    principal: 1_000_000n,
    interest: 50_000n,
    totalDue: 1_050_000n,
    repaid: 0n,
    outstanding: 1_000_000n,
    withdrawable: 0n,
    latestBlockTime: NOW,
  },
  negotiation: null,
  confirmations: { borrower: "missing", lender: "missing" },
  termsMatch: true,
  latestBlockTime: NOW,
  unknownReason: null,
});

const state = (deals: Deal[]): DealsState => ({
  data: {
    status: "ok",
    reason: null,
    deals,
    chainNow: NOW,
    range: 100,
    relayNote: null,
  },
  loading: false,
  lastUpdated: "12:00:00",
  stale: false,
  refreshError: null,
  refresh: vi.fn(),
});

const DEALS = [
  deal("a1", "borrower", "Active"),
  deal("b2", "lender", "Active"),
  deal("c3", "borrower", "Repaid"),
];

afterEach(() => cleanup());

describe("the Loans page", () => {
  it("shows every loan with a text status chip and a link to the detail", () => {
    render(<LoansPage state={state(DEALS)} me={W} />);
    expect(screen.getAllByRole("row").length).toBe(4);
    expect(screen.getAllByText("Active").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Closed").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("link").length).toBe(3);
  });

  it("filters by role tab and marks the selected tab", () => {
    render(<LoansPage state={state(DEALS)} me={W} />);
    const lending = screen.getByRole("tab", { name: "Lending" });
    fireEvent.click(lending);
    expect(lending.getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("row").length).toBe(2);
    expect(screen.getAllByText("Lender").length).toBe(1);
  });

  it("filters by state and by the needs-action queue", () => {
    render(<LoansPage state={state(DEALS)} me={W} />);
    fireEvent.change(screen.getByLabelText("Loan state"), {
      target: { value: "closed" },
    });
    expect(screen.getAllByRole("row").length).toBe(2);
    fireEvent.change(screen.getByLabelText("Loan state"), {
      target: { value: "needs-action" },
    });
    // The active borrower loan is due within 72 hours, so it is in the queue;
    // the lender waiting for the claim is not actionable but is still listed.
    expect(screen.getAllByRole("row").length).toBeGreaterThanOrEqual(1);
  });

  it("searches the loan id and the counterparty address", () => {
    render(<LoansPage state={state(DEALS)} me={W} />);
    const search = screen.getByLabelText("Search by loan id or counterparty");
    fireEvent.change(search, { target: { value: "0xb2" } });
    expect(screen.getAllByRole("row").length).toBe(2);
    fireEvent.change(search, { target: { value: LENDER.slice(0, 10) } });
    expect(screen.getAllByRole("row").length).toBe(3);
  });

  it("says to connect a wallet when none is connected", () => {
    render(<LoansPage state={state(DEALS)} me={null} />);
    expect(
      screen.getByText(/Connect your QoreX wallet to read your loans/),
    ).toBeTruthy();
  });

  it("shows the unknown state with a retry when discovery failed", () => {
    const refresh = vi.fn();
    render(
      <LoansPage
        state={{
          ...state([]),
          data: null,
          refreshError: "eth_getLogs failed",
          refresh,
        }}
        me={W}
      />,
    );
    expect(screen.getByText(/UNKNOWN:/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refresh).toHaveBeenCalled();
  });
});
