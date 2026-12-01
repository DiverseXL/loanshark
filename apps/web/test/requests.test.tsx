// @vitest-environment jsdom
//
// MOCK negotiations. The Requests page splits received from sent, shows the
// state of each and opens the existing request form in the right-hand panel.
// No relay is contacted and no wallet is created.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Deal } from "@loanshark/dashboard-model";
import { RequestsPage } from "../src/dashboard/RequestsPage.js";
import { NOT_DEPLOYED } from "../src/negotiation/deployment.js";
import type { DealsState } from "../src/dashboard/useDeals.js";

const W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";
const B = "qor1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";

const negotiation = (id: string, direction: "sent" | "received", offer: boolean): Deal => ({
  id: `0x${id.repeat(64)}`.slice(0, 66),
  requestId: `req-${id}`,
  loanId: null,
  onChain: false,
  role: direction === "sent" ? "borrower" : "lender",
  loan: null,
  negotiation: {
    requestId: `req-${id}`,
    direction,
    borrowerW: B,
    lenderW: W,
    offer: offer
      ? {
          requestId: `req-${id}`,
          loanId: null,
          terms: null,
          verified: true,
          eligible: true,
          failedChecks: 0,
        }
      : null,
    receivedAt: "2026-11-20T10:00:00.000Z",
    verified: true,
  },
  confirmations: { borrower: "unknown", lender: "unknown" },
  termsMatch: "unknown",
  latestBlockTime: null,
  unknownReason: null,
});

const state = (deals: Deal[]): DealsState => ({
  data: {
    status: "ok",
    reason: null,
    deals,
    chainNow: 1_000_000n,
    range: 100,
    relayNote: null,
  },
  loading: false,
  lastUpdated: "12:00:00",
  stale: false,
  refreshError: null,
  refresh: vi.fn(),
});

const renderPage = (deals: Deal[]) =>
  render(
    <RequestsPage
      state={state(deals)}
      deps={null}
      deployment={NOT_DEPLOYED}
      walletAddress={W}
      walletEvm={null}
      sentRequests={[]}
      onRequestSent={vi.fn()}
    />,
  );

afterEach(() => cleanup());

describe("the Requests page", () => {
  it("splits received from sent with a plain-language state", () => {
    renderPage([negotiation("aa", "received", true), negotiation("bb", "sent", false)]);
    expect(screen.getByText("Received")).toBeTruthy();
    expect(screen.getByText("Sent")).toBeTruthy();
    expect(screen.getByText(/Offer verified/)).toBeTruthy();
    expect(screen.getByText(/Request only/)).toBeTruthy();
  });

  it("offers the matching action for each state", () => {
    renderPage([negotiation("aa", "received", true), negotiation("bb", "received", false)]);
    expect(screen.getByRole("button", { name: "Review the offer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open the forms" })).toBeTruthy();
  });

  it("opens the new request form in a right-hand panel", () => {
    renderPage([]);
    fireEvent.click(screen.getByRole("button", { name: "New request" }));
    expect(screen.getByRole("complementary", { name: "New request" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("complementary", { name: "New request" })).toBeNull();
  });

  it("shows the plain read-failed notice and keeps the reason inside Technical details", () => {
    render(
      <RequestsPage
        state={{
          ...state([]),
          stale: true,
          refreshError: "the relay refused the read",
        }}
        deps={null}
        deployment={NOT_DEPLOYED}
        walletAddress={W}
        walletEvm={null}
        sentRequests={[]}
        onRequestSent={vi.fn()}
      />,
    );
    expect(screen.getByText("We could not read the network just now.")).toBeTruthy();
    expect(screen.queryByText(/STALE:/)).toBeNull();
    expect(screen.queryByText(/UNKNOWN:/)).toBeNull();
    expect(screen.getByText(/the relay refused the read/)).toBeTruthy();
  });

  it("adds no second navigation landmark and no h1 of its own", () => {
    renderPage([]);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });
});
