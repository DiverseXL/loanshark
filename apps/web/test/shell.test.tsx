// @vitest-environment jsdom
//
// MOCK wallet data. These tests render the shell itself: one navigation, a menu
// button on narrow screens, the wallet block, the refresh label and the
// attention count. No provider is created and no chain is contacted.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell, NAV, type WalletView } from "../src/shell/AppShell.js";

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
    { label: "TestUSD", value: null, address: "0x00000000000000000000000000000000000000aa" },
  ],
};

const renderShell = (active = "overview") =>
  render(
    <AppShell
      active={active}
      title="Overview"
      wallet={wallet}
      onConnect={vi.fn()}
      onDisconnect={vi.fn()}
      refresh={{ onRefresh: vi.fn(), lastUpdated: "12:00:00", stale: false, busy: false }}
      attentionCount={3}
    >
      <p>content</p>
    </AppShell>,
  );

afterEach(() => cleanup());

describe("the one shell", () => {
  it("renders every section once and marks the active one", () => {
    renderShell("overview");
    expect(NAV.map((entry) => entry.label)).toEqual([
      "Overview",
      "Loans",
      "Requests",
      "Setup",
      "Diagnostics",
      "Readiness",
    ]);
    for (const entry of NAV) {
      expect(screen.getAllByRole("link", { name: new RegExp(entry.label) }).length).toBe(1);
    }
    const active = screen.getByRole("link", { name: /Overview/ });
    expect(active.getAttribute("aria-current")).toBe("page");
  });

  it("shows the wallet, its guard chips and Unknown money honestly", () => {
    renderShell();
    expect(screen.getByText(/qor1hklqws\.\.\.4eykrn/)).toBeTruthy();
    expect(screen.getByText(/identity match/)).toBeTruthy();
    expect(screen.getByText(/seal unlocked/)).toBeTruthy();
    expect(screen.getByText("1.2345")).toBeTruthy();
    expect(screen.getAllByText("Unknown").length).toBe(1);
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
        title="Overview"
        wallet={{ ...wallet, connected: false }}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
        refresh={{ onRefresh: vi.fn(), lastUpdated: "12:00:01", stale: true, busy: false }}
        attentionCount={1}
      >
        <p>content</p>
      </AppShell>,
    );
    expect(screen.getByText(/STALE - last updated 12:00:01/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy();
  });

  it("puts the attention count in the tab title and the nav", () => {
    renderShell();
    expect(document.title).toContain("3 needs you");
    expect(screen.getByLabelText("3 need attention").textContent).toBe("3");
  });
});
