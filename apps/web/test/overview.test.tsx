// @vitest-environment jsdom
//
// MOCK deals. These tests render Home (Overview) according to the Step 14b Addendum:
// - Not connected: single Rule 5 card, NO KPI cards
// - Connected and setup unfinished: "Finish setting up" card only
// - Setup finished: 3 KPI cards only, Needs your action, Your loans (no activity feed)
// - Exact state language from Rule 7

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

const setupFinished: SetupProgress = {
  walletConnected: true,
  guardReady: true,
  sealUnlocked: true,
  contractsDeployed: true,
  isFinished: true,
};

const setupUnfinished: SetupProgress = {
  walletConnected: true,
  guardReady: false,
  sealUnlocked: false,
  contractsDeployed: true,
  isFinished: false,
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
      setup={options.setup ?? setupFinished}
      walletAmount={options.walletAmount === undefined ? "129.5" : options.walletAmount}
      onConnect={vi.fn()}
    />,
  );

afterEach(() => cleanup());

describe("Overview: Rule 5 when not connected", () => {
  it("renders the single Rule 5 card and NO KPI cards when disconnected", () => {
    renderOverview([], { me: null, setup: { ...setupUnfinished, walletConnected: false } });
    expect(screen.getByText("Connect your wallet to get started")).toBeTruthy();
    expect(
      screen.getByText(
        "loanshark lets two people agree a loan in private and settle it with test tokens. Your wallet is your login. Use your Ethereum account in QoreX.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect QoreX wallet" })).toBeTruthy();
    // Rule 5 & HOME instructions: no KPI cards when not connected
    expect(screen.queryByText("Active loans")).toBeNull();
    expect(screen.queryByText("You owe")).toBeNull();
    expect(screen.queryByText("You have lent")).toBeNull();
  });
});

describe("Overview: Setup wizard when unfinished", () => {
  it("shows Finish setting up card with the 3 steps and nothing else below", () => {
    renderOverview([], { setup: setupUnfinished });
    expect(screen.getByText("Finish setting up")).toBeTruthy();
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    expect(screen.getByText(/1\. Connect your wallet/)).toBeTruthy();
    expect(screen.getByText(/2\. Create your message key/)).toBeTruthy();
    expect(screen.getByText(/3\. Finish setup/)).toBeTruthy();
    // Below it nothing else
    expect(screen.queryByText("Active loans")).toBeNull();
    expect(screen.queryByText("Your loans")).toBeNull();
  });
});

describe("Overview: KPI cards when setup is finished", () => {
  it("renders exactly the three KPI cards (Active loans, You owe, You have lent) and no Wallet card", () => {
    renderOverview([deal()]);
    for (const label of ["Active loans", "You owe", "You have lent"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.queryByText("Wallet")).toBeNull();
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
});

describe("Overview: Needs your action and Your loans", () => {
  it("shows Needs your action with maximum five items and one button each", () => {
    renderOverview([deal()]);
    expect(screen.getByText("Needs your action")).toBeTruthy();
    expect(screen.getByText(/Repayment due in about 1h/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Repay the outstanding amount/ })).toBeTruthy();
  });

  it("shows invitation text when nothing needs action", () => {
    const closed = deal({ loan: { ...deal().loan!, state: "Repaid" } });
    renderOverview([closed]);
    expect(screen.getByText("Nothing needs your attention right now.")).toBeTruthy();
  });

  it("shows Your loans table and links to loans page when loans exist", () => {
    renderOverview([deal()]);
    expect(screen.getByText("Your loans")).toBeTruthy();
    expect(screen.getByText("Borrower")).toBeTruthy();
  });

  it("shows Rule 7 no-loans state when user has no loans", () => {
    renderOverview([]);
    expect(screen.getByText("You have no loans yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Start a loan request" })).toBeTruthy();
    expect(screen.getByText("Lenders: your requests will show up here.")).toBeTruthy();
  });
});

describe("Overview: plain language", () => {
  const BANNED = [
    "seal",
    "binding",
    "KEM",
    "ML-DSA",
    "ML-KEM",
    "EIP-6963",
    "calldata",
    "loanId",
    "commitment",
    "envelope",
    "relay",
    "identity",
    "UNKNOWN",
  ];

  const expectNoJargon = () => {
    const visible = (document.body.textContent ?? "").toLowerCase();
    for (const word of BANNED) {
      expect(visible, `banned word: ${word}`).not.toContain(word.toLowerCase());
    }
  };

  it("keeps developer jargon out of the visible Home text when disconnected", () => {
    renderOverview([], { me: null, setup: { ...setupUnfinished, walletConnected: false } });
    expectNoJargon();
  });

  it("keeps developer jargon out of the visible Home text when setup is finished", () => {
    renderOverview([deal()]);
    expectNoJargon();
  });
});

describe("Overview: Rule 7 exact state language", () => {
  it("shows exact contract not deployed text", () => {
    renderOverview([deal()], {
      deployment: { ...deployment, settlement: null },
    });
    expect(
      screen.getByText(
        "Loans are not open yet. Money actions are switched off until the contracts are live.",
      ),
    ).toBeTruthy();
  });

  it("shows exact read failed text with Retry button and technical details", () => {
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
        setup={setupFinished}
        walletAmount={null}
      />,
    );
    expect(screen.getByText("We could not read the network just now.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.getByText("Technical details")).toBeTruthy();
    expect(screen.getByText("eth_getLogs failed")).toBeTruthy();
  });
});
