// @vitest-environment jsdom
//
// Landing tests. jsdom has no canvas and no animation loop, so the hero is
// given a labelled MOCK engine loader. The mock records construction and
// destroy; it draws nothing and never touches a canvas context.
//
// What this covers: the real h1 text, the tagline, both links, lazy creation
// and teardown, the reduced-motion default and the pause toggle, the deployment
// status variants, and the three plain-language privacy cards that replaced the
// generated table (the table now lives on #/privacy).

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Landing } from "../src/landing/Landing.js";
import { PRIVACY_SUMMARY } from "../src/landing/privacy-summary.js";
import type { SharkEngineModule } from "../src/landing/Hero.js";
import { NOT_DEPLOYED } from "../src/negotiation/deployment.js";

class MockEngine {
  static created: MockEngine[] = [];
  destroyed = false;
  constructor() {
    MockEngine.created.push(this);
  }
  destroy(): void {
    this.destroyed = true;
  }
}

const mockLoader = (async () => ({
  OceanEngine: MockEngine,
})) as unknown as () => Promise<SharkEngineModule>;

let reducedMotion = false;

const matchMedia = (query: string): MediaQueryList =>
  ({
    matches: query.includes("prefers-reduced-motion") ? reducedMotion : false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;

const stubFetch = (body: unknown): void => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => body })),
  );
};

const renderLanding = (): ReturnType<typeof render> =>
  render(<Landing engineLoader={mockLoader} />);

beforeEach(() => {
  reducedMotion = false;
  MockEngine.created = [];
  vi.stubGlobal("matchMedia", matchMedia);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  stubFetch(NOT_DEPLOYED);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("landing hero", () => {
  it("renders the real headline, tagline and both navigation targets", async () => {
    renderLanding();
    expect(screen.getByRole("heading", { level: 1, name: "loanshark" })).toBeDefined();
    expect(screen.getByText("private one-to-one loans on QoreChain")).toBeDefined();
    expect(screen.getByText(/testnet demo, no real funds/)).toBeDefined();
    expect(screen.getByRole("link", { name: "open the app" }).getAttribute("href")).toBe(
      "#/overview",
    );
    expect(screen.getByRole("link", { name: "how it works" }).getAttribute("href")).toBe(
      "#how-it-works",
    );
    expect(screen.queryByText("DIANA TESTNET")).toBeNull();
    await waitFor(() => expect(MockEngine.created).toHaveLength(1));
  });

  it("creates the engine after first paint and destroys it on unmount", async () => {
    const view = renderLanding();
    expect(MockEngine.created).toHaveLength(0);
    await waitFor(() => expect(MockEngine.created).toHaveLength(1));
    view.unmount();
    expect(MockEngine.created[0]?.destroyed).toBe(true);
  });

  it("shows the canvas as decoration only", async () => {
    renderLanding();
    const canvas = document.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas?.parentElement?.getAttribute("aria-hidden")).toBe("true");
    await waitFor(() => expect(MockEngine.created).toHaveLength(1));
  });
});

describe("reduced motion and the pause toggle", () => {
  it("starts paused when the system asks for reduced motion", async () => {
    reducedMotion = true;
    renderLanding();
    const toggle = screen.getByRole("button", { name: "play animation" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(MockEngine.created).toHaveLength(1));
  });

  it("toggles the label and aria-pressed", async () => {
    renderLanding();
    const toggle = screen.getByRole("button", { name: "pause animation" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await waitFor(() => expect(MockEngine.created).toHaveLength(1));
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "play animation" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "play animation" }).getAttribute("aria-pressed"),
    ).toBe("true");
    await waitFor(() => expect(MockEngine.created.length).toBeGreaterThanOrEqual(2));
  });
});

describe("what is live", () => {
  it("says the contracts are not deployed when settlement is null", async () => {
    renderLanding();
    expect(await screen.findByText("contracts: not deployed")).toBeDefined();
  });

  it("shows the addresses and a copy button when a deployment is present", async () => {
    stubFetch({
      format: "loanshark-deployment-config-v1",
      chainId: 9800,
      settlement: "0x0000000000000000000000000000000000000099",
      tokens: [
        {
          label: "TestUSD",
          address: "0x97143B771D34ddb9130b807b135Ae675A5a963CA",
          decimals: 6,
        },
      ],
    });
    renderLanding();
    // The settlement address appears twice on purpose: in the sentence and in
    // the copy row. Both are the same value from deployment.json.
    const shown = await screen.findAllByText("0x0000000000000000000000000000000000000099");
    expect(shown).toHaveLength(2);
    expect(screen.getAllByText("0x97143B771D34ddb9130b807b135Ae675A5a963CA")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "copy" })).toHaveLength(2);
    expect(screen.queryByText("contracts: not deployed")).toBeNull();
  });

  it("lists every status item with its evidence path", async () => {
    renderLanding();
    expect(await screen.findByText("A live loan on Diana")).toBeDefined();
    expect(screen.getByText("docs/evidence/phase-11-owner-run.md")).toBeDefined();
  });
});

describe("privacy summary", () => {
  it("renders the heading, the lede and the three cards", async () => {
    renderLanding();
    expect(
      await screen.findByRole("heading", { level: 2, name: PRIVACY_SUMMARY.heading }),
    ).toBeDefined();
    expect(screen.getByText(PRIVACY_SUMMARY.lede)).toBeDefined();
    expect(PRIVACY_SUMMARY.cards).toHaveLength(3);
    for (const card of PRIVACY_SUMMARY.cards) {
      expect(screen.getByRole("heading", { level: 3, name: card.title })).toBeDefined();
      expect(screen.getByText(card.body)).toBeDefined();
    }
  });

  it("links to the full table on its own route", async () => {
    renderLanding();
    const link = await screen.findByRole("link", { name: PRIVACY_SUMMARY.linkLabel });
    expect(link.getAttribute("href")).toBe("#/privacy");
  });

  it("no longer renders the generated footprint table", async () => {
    renderLanding();
    expect(await screen.findByText(PRIVACY_SUMMARY.lede)).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
