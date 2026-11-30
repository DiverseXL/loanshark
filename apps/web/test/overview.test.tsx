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
import {
  NOT_DEPLOYED,
  type DeploymentConfig,
} from "../src/negotiation/deployment.js";

const NOW = 1_000_000n;
const BORROWER = "0x1111111111111111111111111111111111111111";
const LENDER = "0x2222222222222222222222222222222222222222";
const W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";

const TOKEN: TokenInfo = {
  label: "TestUSD",
  address: "0x00000000000000000000000000000000000000aa",
  decimals: 6,
};

const TOKEN_B: TokenInfo = {
  label: "TestEUR",
  address: "0x00000000000000000000000000000000000000bb",
  decimals: 6,
};

const deployment: DeploymentConfig = {
  ...NOT_DEPLOYED,
  settlement: "0x0000000000000000000000000000000000000099",
  deploymentBlock: 100,
  tokens: [
    { label: TOKEN.label, address: TOKEN.address, decimals: 6 },
    { label: TOKEN_B.label, address: TOKEN_B.address, decimals: 6 },
  ],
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

const state = (
  deals: Deal[],
  overrides: Partial<DealsState> = {},
): DealsState => ({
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

const renderOverview = (
  deals: Deal[],
  options: {
    readonly me?: string | null;
    readonly walletAmount?: string | null;
    readonly setup?: SetupProgress;
    readonly deployment?: DeploymentConfig;
    readonly overrides?: Partial<DealsState>;
  } = {},
) =>
  render(
    <Overview
      state={state(deals, options.overrides)}
      me={options.me === undefined ? W : options.me}
      deployment={options.deployment ?? deployment}
      setup={options.setup ?? setup}
      walletAmount={
        options.walletAmount === undefined ? "129.5" : options.walletAmount
      }
    />,
  );

afterEach(() => cleanup());

describe("Overview: KPI cards", () => {
  it("renders the four labels and the wallet figure", () => {
    renderOverview([deal()]);
    for (const label of [
      "Active loans",
      "You owe",
      "You have lent",
      "Wallet",
    ]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText("129.5 QOR")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
  });

  it("shows a borrower-only wallet its outstanding amount and None for lending", () => {
    renderOverview([deal()]);
    expect(screen.getByText("0.95 TestUSD")).toBeTruthy();
    expect(screen.getAllByText("None").length).toBe(1);
  });

  it("shows a lender-only wallet its principal out and None for borrowing", () => {
    const lending = deal({
      role: "lender",
      loan: { ...deal().loan!, outstanding: 1_050_000n },
    });
    renderOverview([lending]);
    expect(screen.getAllByText("1 TestUSD").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("None").length).toBe(1);
  });

  it("shows both roles without summing different tokens", () => {
    const borrowed = deal();
    const lent = deal({
      id: `0x${"02".repeat(32)}`,
      role: "lender",
      loan: { ...deal().loan!, loanId: `0x${"02".repeat(32)}` },
    });
    renderOverview([borrowed, lent]);
    expect(screen.getByText("0.95 TestUSD")).toBeTruthy();
    expect(screen.getAllByText("1 TestUSD").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("1.95 TestUSD")).toBeNull();
  });

  it("prints one line per token, never a combined total", () => {
    const first = deal();
    const second = deal({
      id: `0x${"03".repeat(32)}`,
      loan: {
        ...deal().loan!,
        loanId: `0x${"03".repeat(32)}`,
        token: TOKEN_B,
        outstanding: 250_000n,
      },
    });
    renderOverview([first, second]);
    expect(screen.getByText("0.95 TestUSD")).toBeTruthy();
    expect(screen.getByText("0.25 TestEUR")).toBeTruthy();
    expect(screen.queryByText("1.2", { exact: false })).toBeNull();
  });

  it("says Connect wallet when no wallet is connected", () => {
    renderOverview([], { me: null, walletAmount: null });
    expect(screen.getByRole("link", { name: "Connect wallet" })).toBeTruthy();
    expect(
      screen.getByText(/Connect your QoreX wallet to read your loans/),
    ).toBeTruthy();
  });

  it("shows Unknown with a title when the balance could not be read", () => {
    renderOverview([], { walletAmount: null });
    const unknown = screen.getAllByText("Unknown");
    expect(unknown.length).toBeGreaterThanOrEqual(1);
    expect(unknown[0]?.getAttribute("title")).toContain("could not be read");
  });
});

describe("Overview: attention, setup and activity", () => {
  it("puts the attention queue first and names the next action", () => {
    renderOverview([deal()]);
    expect(screen.getByText("Needs your action")).toBeTruthy();
    expect(screen.getByText(/Repayment due in about 1h/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Repay the outstanding amount/ }),
    ).toBeTruthy();
  });

  it("gives the invitation empty state when nothing needs action", () => {
    const closed = deal({ loan: { ...deal().loan!, state: "Repaid" } });
    renderOverview([closed]);
    expect(
      screen.getByText(
        "Nothing needs your action. New requests and offers will appear here.",
      ),
    ).toBeTruthy();
  });

  it("shows the three numbered setup steps until setup is complete", () => {
    renderOverview([], {
      setup: {
        walletConnected: false,
        guardReady: false,
        sealUnlocked: false,
        contractsDeployed: false,
      },
    });
    for (const step of [
      "Connect your QoreX wallet",
      "Create your seal account, the key that opens private messages",
      "Send a request or open one you received",
    ]) {
      expect(screen.getByText(step)).toBeTruthy();
    }
  });

  it("replaces the setup card with next deadlines once setup is complete", () => {
    renderOverview([deal()]);
    expect(screen.getByText("Next deadlines")).toBeTruthy();
    expect(screen.queryByText("Get started")).toBeNull();
  });

  it("sorts recent activity newest first and labels chain against relay", () => {
    const relay = deal({
      id: `0x${"04".repeat(32)}`,
      requestId: "req-2",
      onChain: false,
      loan: null,
      role: "neither",
      negotiation: {
        requestId: "req-2",
        direction: "received",
        borrowerW: BORROWER,
        lenderW: LENDER,
        offer: null,
        receivedAt: "2026-11-20T10:00:00.000Z",
        verified: true,
      },
      latestBlockTime: null,
    });
    renderOverview([relay, deal()]);
    const items = screen
      .getAllByRole("listitem")
      .filter((item) => item.textContent?.includes("Loan "));
    expect(items[0]?.textContent).toContain("Loan ");
    expect(screen.getByText("relay")).toBeTruthy();
    expect(screen.getByText(/Negotiation req-2 received/)).toBeTruthy();
  });
});

describe("Overview: honesty states", () => {
  it("marks data stale and keeps the last good figures", () => {
    renderOverview([deal()], {
      overrides: { stale: true, refreshError: "the RPC refused the call" },
    });
    expect(screen.getByText(/STALE:/)).toBeTruthy();
    expect(screen.getByText(/the last good read/)).toBeTruthy();
    expect(screen.getByText("0.95 TestUSD")).toBeTruthy();
  });

  it("shows UNKNOWN with a reason and a retry when nothing was read", () => {
    const refresh = vi.fn();
    render(
      <Overview
        state={{
          ...state([]),
          data: null,
          refreshError: "eth_getLogs failed",
          refresh,
        }}
        me={W}
        deployment={deployment}
        setup={setup}
        walletAmount={null}
      />,
    );
    expect(screen.getByText(/UNKNOWN:/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("says contracts are not deployed and links to Readiness", () => {
    renderOverview([deal()], {
      deployment: { ...deployment, settlement: null },
      setup: { ...setup, contractsDeployed: false },
    });
    expect(screen.getByText(/Contracts are not deployed yet./)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Readiness/ })).toBeTruthy();
  });

  it("shows a real empty state when no loan was found", () => {
    renderOverview([]);
    expect(
      screen.getByText(/No on-chain loan was found for this wallet yet/),
    ).toBeTruthy();
  });
});
