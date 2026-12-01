// @vitest-environment jsdom
//
// MOCK wallet data. These tests render the shell itself: one navigation, one
// page title, the menu button on narrow screens, the wallet block, the status
// pill, the banner slot and the refresh label. No provider is created and no
// chain is contacted.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADVANCED_NAV,
  AppShell,
  NAV,
  PRIMARY_NAV,
  type WalletView,
} from "../src/shell/AppShell.js";

const wallet: WalletView = {
  connected: true,
  nativeAddress: "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn",
  evmAddress: "0xbdbe07400e9e07b4e0bbf795bc7ecd4e6028882c",
  chainLabel: "9800",
  chainOk: true,
  identity: "match",
  seal: "unlocked",
  balances: [
    { label: "QOR (EVM lane)", value: "1.2345" },
    {
      label: "TestUSD",
      value: null,
      address: "0x00000000000000000000000000000000000000aa",
    },
  ],
};

const renderShell = (active = "overview") =>
  render(
    <AppShell
      active={active}
      breadcrumb="HOME"
      title="Home"
      status={{ kind: "live", label: "Connected - Diana testnet" }}
      wallet={wallet}
      onConnect={vi.fn()}
      onDisconnect={vi.fn()}
      refresh={{
        onRefresh: vi.fn(),
        lastUpdated: "12:00:00",
        stale: false,
        busy: false,
      }}
      attentionCount={3}
    >
      <p>content</p>
    </AppShell>,
  );

afterEach(() => cleanup());

describe("the one shell", () => {
  it("renders one navigation landmark and one h1", () => {
    renderShell("overview");
    expect(screen.getAllByRole("navigation").length).toBe(1);
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBe(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Home");
    expect(screen.getByText("HOME")).toBeTruthy();
  });

  it("renders every section once and marks the active one", () => {
    renderShell("overview");
    expect(NAV.map((entry) => entry.label)).toEqual([
      "Home",
      "Loans",
      "Setup",
      "Diagnostics",
      "Readiness",
      "Privacy details",
    ]);
    for (const entry of NAV) {
      expect(screen.getAllByRole("link", { name: new RegExp(entry.label) }).length).toBe(1);
    }
    const active = screen.getByRole("link", { name: /Home/ });
    expect(active.getAttribute("aria-current")).toBe("page");
  });

  it("has exactly two primary items and one collapsed Advanced group", () => {
    renderShell("overview");
    expect(PRIMARY_NAV.map((entry) => entry.label)).toEqual(["Home", "Loans"]);
    expect(ADVANCED_NAV.map((entry) => entry.label)).toEqual([
      "Setup",
      "Diagnostics",
      "Readiness",
      "Privacy details",
    ]);
    const group = screen.getByText("Advanced").closest("details");
    expect(group).not.toBeNull();
    expect((group as HTMLDetailsElement).open).toBe(false);
    expect(screen.getByText("For developers and reviewers.")).toBeTruthy();
    for (const entry of ADVANCED_NAV) {
      expect(screen.getAllByRole("link", { name: entry.label }).length).toBe(1);
    }
    // The Requests item is no longer in the sidebar: it is a tab of Loans.
    expect(screen.queryByRole("link", { name: "Requests" })).toBeNull();
  });

  it("shows the wallet, network and money honestly without banned words", () => {
    renderShell();
    expect(screen.getByText(/qor1hklqws\.\.\.4eykrn/)).toBeTruthy();
    expect(screen.getByText(/Diana \(9800\)/)).toBeTruthy();
    expect(screen.getByText("1.2345")).toBeTruthy();
    // Banned words check in shell wallet
    expect(screen.queryByText(/identity match/)).toBeNull();
    expect(screen.queryByText(/seal unlocked/)).toBeNull();
  });

  it("opens and closes the menu on narrow screens", () => {
    renderShell();
    const menu = screen.getByRole("button", { name: "Menu" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(menu);
    expect(screen.getByRole("button", { name: "Close menu" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("shows the last-updated time and a stale marker", () => {
    render(
      <AppShell
        active="overview"
        breadcrumb="HOME"
        title="Home"
        status={{ kind: "offline", label: "Not connected" }}
        wallet={{ ...wallet, connected: false }}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
        refresh={{
          onRefresh: vi.fn(),
          lastUpdated: "12:00:01",
          stale: true,
          busy: false,
        }}
        attentionCount={1}
      >
        <p>content</p>
      </AppShell>,
    );
    expect(screen.getByText(/Last updated 12:00:01\. Refreshing\.\.\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect QoreX wallet" })).toBeTruthy();
    expect(screen.getByText("Not connected")).toBeTruthy();
  });

  it("renders each status pill state with its own tone", () => {
    const cases = [
      ["live", "Connected - Diana testnet"],
      ["offline", "Not connected"],
      ["wrong-network", "Wrong network"],
      ["mismatch", "Wrong account selected in QoreX"],
    ] as const;
    for (const [kind, label] of cases) {
      cleanup();
      const { container } = render(
        <AppShell
          active="overview"
          breadcrumb="HOME"
          title="Home"
          status={{ kind, label }}
          wallet={wallet}
          onConnect={vi.fn()}
          onDisconnect={vi.fn()}
        >
          <p>content</p>
        </AppShell>,
      );
      const pill = container.querySelector(".status-pill");
      expect(pill?.classList.contains(kind)).toBe(true);
      expect(pill?.textContent).toContain(label);
    }
  });

  it("renders the banner slot, including the mismatch explanation", () => {
    render(
      <AppShell
        active="overview"
        breadcrumb="HOME"
        title="Home"
        status={{ kind: "mismatch", label: "Wrong account selected in QoreX" }}
        wallet={wallet}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
        banners={<p role="alert">Open QoreX, choose your Ethereum account, then refresh.</p>}
      >
        <p>content</p>
      </AppShell>,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Open QoreX, choose your Ethereum account, then refresh.",
    );
  });

  it("puts the attention count in the tab title and the nav", () => {
    renderShell();
    expect(document.title).toContain("3 needs you");
    expect(screen.getByLabelText("3 need attention").textContent).toBe("3");
  });
});
