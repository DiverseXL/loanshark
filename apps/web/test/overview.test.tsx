// @vitest-environment jsdom
//
// MOCK deals. These tests render Overview from a hand-built DealsState: no
// provider, no relay, no chain. The discovery layer itself is tested in
// packages/loan-discovery and on the in-process Hardhat network.

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Deal, TokenInfo } from "@loanshark/dashboard-model";
import { Overview, type SetupProgress } from "../src/dashboard/Overview.js";
import type { DealsState } from "../src/dashboard/useDeals.js";
import { NOT_DEPLOYED, type DeploymentConfig } from "../src/negotiation/deployment.js";

const NOW = 1_000_000n;
const BORROWER = "0x1111111111111111111111111111111111111111";
const LENDER = "0x2222222222222222222222222222222222222222";
const W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";

const TOKEN: TokenInfo = {
  label: "TestUSD",
  address: "0x00000000000000000000000000000000000000aa",
  decimals: 6,
};

const deployment: DeploymentConfig = {
  ...NOT_DEPLOYED,
  settlement: "0x0000000000000000000000000000000000000099",
  deploymentBlock: 100,
  tokens: [{ label: TOKEN.label, address: TOKEN.address, decimals: 6 }],
};

const setup: SetupProgress = {
  walletConnected: true,
  guardReady: true,
  sealUnlocked: true,
  contractsDeployed: true,
};

const terms = (overrides: Record<string, unknown> = {}) => ({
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
  ...overrides,
});

const deal = (overrides: Partial<Deal> = {}): Deal => ({
  id: `0x${"01".repeat(32)}`,
  requestId: null,
  loanId: `0x${"01".repeat(32)}`,
  onChain: true,
  role: "borrower",
  loan: {
    loanId: `0x${"01".repeat(32)}`,
    state: "Active",
    terms: terms() as never,
    token: TOKEN,
    principal: 1_000_000n,
    interest: 50_000n,
    totalDue: 1_050_000n,
    repaid: 100_000n,
    outstanding: 950_000n,
    withdrawable: 0n,
    latestBlockTime: NOW,
  },
  negotiation: null,
  confirmations: { borrower: "verified", lender: "verified" },
  termsMatch: true,
  latestBlockTime: NOW,
  unknownReason: null,
  ...overrides,
});

const state = (deals: Deal[], overrides: Partial<DealsState> = {}): DealsState => ({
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
  ...overrides,
});

afterEach(() => cleanup());

describe("Overview: role summaries", () => {
  it("shows a borrower-only wallet its borrowing figures and no lending group", () => {
    render(<Overview state={state([deal()])} me={W} deployment={deployment} setup={setup} />);
    expect(screen.getByText("Borrowing")).toBeTruthy();
    expect(screen.getByText("0.95 TestUSD")).toBeTruthy();
    expect(screen.getByText(/You are not lending anything yet/)).toBeTruthy();
  });

  it("shows a lender-only wallet principal out and interest expected", () => {
    const lending = deal({ role: "lender", loan: { ...deal().loan!, outstanding: 1_050_000n } });
    render(<Overview state={state([lending])} me={W} deployment={deployment} setup={setup} />);
    expect(screen.getByText("Principal out")).toBeTruthy();
    expect(screen.getByText("0.05 TestUSD")).toBeTruthy();
    expect(screen.getByText(/You are not borrowing anything yet/)).toBeTruthy();
  });

  it("shows both groups for a both-roles wallet, never summing tokens together", () => {
    const borrowed = deal();
    const lent = deal({
      id: `0x${"02".repeat(32)}`,
      role: "lender",
      loan: { ...deal().loan!, loanId: `0x${"02".repeat(32)}` },
    });
    render(
      <Overview state={state([borrowed, lent])} me={W} deployment={deployment} setup={setup} />,
    );
    expect(screen.getAllByText("TestUSD").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Principal out")).toBeTruthy();
    expect(screen.getByText("Total outstanding")).toBeTruthy();
  });
});

describe("Overview: attention and honesty", () => {
  it("puts the attention queue first and names the next action", () => {
    render(<Overview state={state([deal()])} me={W} deployment={deployment} setup={setup} />);
    expect(screen.getByText("Needs your action")).toBeTruthy();
    expect(screen.getByText(/Repayment due in about 1h/)).toBeTruthy();
  });

  it("says nothing needs action when the queue is empty", () => {
    const closed = deal({ loan: { ...deal().loan!, state: "Repaid" } });
    render(<Overview state={state([closed])} me={W} deployment={deployment} setup={setup} />);
    expect(screen.getByText("Nothing needs your action.")).toBeTruthy();
  });

  it("marks data stale and keeps it visible after a failed refresh", () => {
    render(
      <Overview
        state={state([deal()], { stale: true, refreshError: "the RPC refused the call" })}
        me={W}
        deployment={deployment}
        setup={setup}
      />,
    );
    expect(screen.getByText(/STALE:/)).toBeTruthy();
    expect(screen.getByText(/the last good read/)).toBeTruthy();
    // The figures are still shown, not replaced by an empty state.
    expect(screen.getByText("0.95 TestUSD")).toBeTruthy();
  });

  it("shows UNKNOWN with a reason and a retry when nothing was read", () => {
    const refresh = vi.fn();
    render(
      <Overview
        state={{ ...state([]), data: null, refreshError: "eth_getLogs failed", refresh }}
        me={W}
        deployment={deployment}
        setup={setup}
      />,
    );
    expect(screen.getByText(/UNKNOWN:/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("says contracts are not deployed and links to Readiness", () => {
    render(
      <Overview
        state={state([deal()])}
        me={W}
        deployment={{ ...deployment, settlement: null }}
        setup={{ ...setup, contractsDeployed: false }}
      />,
    );
    expect(screen.getByText("Contracts: not deployed.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Readiness/ })).toBeTruthy();
  });
});
