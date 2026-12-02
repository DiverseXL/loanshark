// @vitest-environment jsdom
//
// MOCK state and MOCK fetch. No relay, no wallet and no network request: these
// tests record the hosted-copy wording for the pages that surface relay data.
//
// The rule under test (Step 15, task 2): when the relay cannot be read and the
// page is not served from localhost or 127.0.0.1, the page says that private
// messaging is unavailable on this copy, instead of a generic read error.

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Deal } from "@loanshark/dashboard-model";
import { Overview } from "../src/dashboard/Overview.js";
import { RequestsPage } from "../src/dashboard/RequestsPage.js";
import {
  HOSTED_RELAY_MESSAGE,
  isHostedCopy,
  isLoopbackHost,
  relayUnavailableOnHostedCopy,
} from "../src/dashboard/hosted.js";
import type { DealsState } from "../src/dashboard/useDeals.js";
import { NOT_DEPLOYED } from "../src/negotiation/deployment.js";

const W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";
const B = "qor1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";

const REAL_LOCATION = window.location;

/** jsdom's location is read-only, so the hostname is replaced for one test. */
function withHost(hostname: string | undefined): void {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: hostname === undefined ? undefined : { hostname },
  });
}

const negotiation = (): Deal => ({
  id: `0x${"a".repeat(64)}`.slice(0, 66),
  requestId: "req-hosted",
  loanId: null,
  onChain: false,
  role: "lender",
  loan: null,
  negotiation: {
    requestId: "req-hosted",
    direction: "received",
    borrowerW: B,
    lenderW: W,
    offer: null,
    receivedAt: "2026-11-20T10:00:00.000Z",
    verified: true,
  },
  confirmations: { borrower: "unknown", lender: "unknown" },
  termsMatch: "unknown",
  latestBlockTime: null,
  unknownReason: null,
});

const state = (options: {
  relayNote: string | null;
  refreshError?: string | null;
  deals?: Deal[];
}): DealsState => ({
  data: {
    status: "ok",
    reason: null,
    deals: options.deals ?? [negotiation()],
    chainNow: 1_000_000n,
    range: 100,
    relayNote: options.relayNote,
  },
  loading: false,
  lastUpdated: "12:00:00",
  stale: false,
  refreshError: options.refreshError ?? null,
  refresh: vi.fn(),
});

const renderRequests = (dealsState: DealsState) =>
  render(
    <RequestsPage
      state={dealsState}
      deps={null}
      deployment={NOT_DEPLOYED}
      walletAddress={W}
      walletEvm={null}
      sentRequests={[]}
      onRequestSent={vi.fn()}
    />,
  );

const renderOverview = (dealsState: DealsState) =>
  render(
    <Overview
      state={dealsState}
      me={W}
      deployment={NOT_DEPLOYED}
      setup={{
        walletConnected: true,
        guardReady: true,
        sealUnlocked: true,
        contractsDeployed: true,
        isFinished: true,
      }}
      walletAmount={null}
    />,
  );

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("MOCK fetch must not be called"))),
  );
});

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "location", { configurable: true, value: REAL_LOCATION });
  vi.unstubAllGlobals();
});

describe("hosted-copy detection", () => {
  it("treats localhost and 127.0.0.1 as local, in any case", () => {
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("LOCALHOST")).toBe(true);
    expect(isLoopbackHost("loanshark.vercel.app")).toBe(false);
    expect(isLoopbackHost("192.168.1.20")).toBe(false);
  });

  it("counts an unknown host as hosted", () => {
    expect(isHostedCopy("localhost")).toBe(false);
    expect(isHostedCopy("127.0.0.1")).toBe(false);
    expect(isHostedCopy("loanshark.vercel.app")).toBe(true);
    expect(isHostedCopy(undefined)).toBe(true);
  });

  it("only explains a relay failure, and only away from loopback", () => {
    const note = "relay inbox UNKNOWN: fetch failed";
    expect(
      relayUnavailableOnHostedCopy({ relayNote: note, hostname: "loanshark.vercel.app" }),
    ).toBe(true);
    expect(relayUnavailableOnHostedCopy({ relayNote: note, hostname: "localhost" })).toBe(false);
    expect(
      relayUnavailableOnHostedCopy({ relayNote: null, hostname: "loanshark.vercel.app" }),
    ).toBe(false);
  });
});

describe("the hosted-copy message on the pages", () => {
  it("Requests shows the limitation instead of a read error", () => {
    withHost("loanshark.vercel.app");
    renderRequests(state({ relayNote: "relay inbox UNKNOWN: fetch failed" }));
    expect(screen.getByText(HOSTED_RELAY_MESSAGE)).toBeDefined();
    expect(screen.queryByText("We could not read the network just now.")).toBeNull();
  });

  it("Requests keeps the generic read error on a local copy", () => {
    withHost("127.0.0.1");
    renderRequests(
      state({ relayNote: "relay inbox UNKNOWN: fetch failed", refreshError: "rpc timeout" }),
    );
    expect(screen.getByText("We could not read the network just now.")).toBeDefined();
    expect(screen.queryByText(HOSTED_RELAY_MESSAGE)).toBeNull();
  });

  it("Requests says nothing about hosting when the relay answered", () => {
    withHost("loanshark.vercel.app");
    renderRequests(state({ relayNote: null }));
    expect(screen.queryByText(HOSTED_RELAY_MESSAGE)).toBeNull();
  });

  it("Home shows the same limitation", () => {
    withHost("loanshark.vercel.app");
    renderOverview(state({ relayNote: "relay inbox UNKNOWN: fetch failed" }));
    expect(screen.getByText(HOSTED_RELAY_MESSAGE)).toBeDefined();
  });

  it("Home shows it even when the chain read also failed, and drops the generic notice", () => {
    withHost("loanshark.vercel.app");
    renderOverview(
      state({ relayNote: "relay inbox UNKNOWN: fetch failed", refreshError: "rpc timeout" }),
    );
    expect(screen.getByText(HOSTED_RELAY_MESSAGE)).toBeDefined();
    expect(screen.queryByText("We could not read the network just now.")).toBeNull();
  });

  it("makes no network request while deciding", () => {
    withHost("loanshark.vercel.app");
    renderRequests(state({ relayNote: "relay inbox UNKNOWN: fetch failed" }));
    expect(vi.mocked(fetch).mock.calls.length).toBe(0);
  });
});
