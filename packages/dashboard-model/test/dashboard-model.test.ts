import { evmAddressOfBech32 } from "@loanshark/chain-client";
import { describe, expect, it } from "vitest";
import {
  attentionItems,
  chipFor,
  countdown,
  deriveRole,
  formatTokenAmount,
  kpis,
  mergeDeals,
  type ChainLoan,
  type Clock,
  type Deal,
  type LoanState,
  type OpenedOffer,
  type RelayItem,
  type TermsLike,
  type TokenInfo,
} from "../src/index.js";

const BORROWER = "0x1111111111111111111111111111111111111111";
const LENDER = "0x2222222222222222222222222222222222222222";
const STRANGER = "0x4444444444444444444444444444444444444444";
const BEADDRESS = "qor19rl4cm2hmr8afy4kldpxz3fka4jguq0agt672h";

const TOKEN_A: TokenInfo = {
  label: "FUSD",
  address: "0x00000000000000000000000000000000000000aa",
  decimals: 6,
};
const TOKEN_B: TokenInfo = {
  label: "TUSD",
  address: "0x00000000000000000000000000000000000000bb",
  decimals: 6,
};

const NOW = 1_000_000n;
const CLOCK: Clock = { chainNow: NOW, localNow: Number(NOW) };

function terms(overrides: Partial<TermsLike> = {}): TermsLike {
  return {
    borrower: BORROWER,
    lender: LENDER,
    token: TOKEN_A.address,
    principal: 1_000_000n,
    interest: 100_000n,
    dueDate: NOW + 30n * 86_400n,
    graceSeconds: 3n * 86_400n,
    fundingDeadline: NOW - 100n,
    claimDeadline: NOW + 86_400n,
    salt: `0x${"00".repeat(32)}`,
    ...overrides,
  };
}

function loan(overrides: Partial<ChainLoan> = {}): ChainLoan {
  const t = overrides.terms ?? terms();
  return {
    loanId: `0x${"01".repeat(32)}`,
    state: "Proposed",
    terms: t,
    token: TOKEN_A,
    principal: t.principal,
    interest: t.interest,
    totalDue: t.principal + t.interest,
    repaid: 0n,
    outstanding: t.principal + t.interest,
    withdrawable: 0n,
    latestBlockTime: NOW,
    ...overrides,
  };
}

function deal(overrides: Partial<Deal> = {}): Deal {
  return {
    id: loan().loanId,
    requestId: null,
    loanId: loan().loanId,
    onChain: true,
    role: "lender",
    loan: loan(),
    negotiation: null,
    confirmations: { borrower: "unknown", lender: "unknown" },
    termsMatch: "unknown",
    latestBlockTime: NOW,
    unknownReason: null,
    ...overrides,
  };
}

function offer(overrides: Partial<OpenedOffer> = {}): OpenedOffer {
  return {
    requestId: "req-1",
    loanId: null,
    terms: terms(),
    verified: true,
    eligible: null,
    failedChecks: null,
    ...overrides,
  };
}

function negotiationItem(overrides: Partial<RelayItem> = {}): RelayItem {
  return {
    id: "env-1",
    kind: "offer",
    requestId: "req-1",
    senderW: "qor1sender",
    recipientW: "qor1recipient",
    createdAt: "2026-11-30T00:00:00Z",
    direction: "received",
    ...overrides,
  };
}

describe("role derivation", () => {
  it("decodes the bech32 form and matches the same 0x account", () => {
    const decoded = evmAddressOfBech32(BEADDRESS);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const t = terms({ borrower: decoded.address, lender: LENDER });

    expect(deriveRole(BEADDRESS, t)).toBe("borrower");
    expect(deriveRole(decoded.address, t)).toBe("borrower");
    expect(deriveRole(BEADDRESS.toUpperCase(), t)).toBe("neither");
    expect(deriveRole(LENDER, t)).toBe("lender");
    expect(deriveRole(STRANGER, t)).toBe("neither");
    expect(deriveRole(null, t)).toBe("neither");
    expect(deriveRole(BEADDRESS, null)).toBe("neither");
  });

  it("formats money in human units per token", () => {
    expect(formatTokenAmount(1_500_000n, TOKEN_A)).toBe("1.5 FUSD");
    expect(formatTokenAmount(1_000_000n, TOKEN_A)).toBe("1 FUSD");
    expect(formatTokenAmount(0n, TOKEN_A)).toBe("0 FUSD");
    expect(formatTokenAmount(12_345n, null)).toBe("12345 units");
  });
});

describe("countdown", () => {
  it("uses the chain clock and labels itself approximate", () => {
    const result = countdown(NOW + 7_200n, NOW, Number(NOW));
    expect(result.status).toBe("future");
    if (result.status !== "future") return;
    expect(result.text).toBe("about 2h 0m");
    expect(result.approximate).toBe(false);
  });

  it("marks a drifted chain clock approximate and a passed deadline passed", () => {
    const drifted = countdown(NOW + 7_200n, NOW, Number(NOW) + 3_600);
    expect(drifted.status === "future" && drifted.approximate).toBe(true);
    expect(countdown(NOW - 1n, NOW, Number(NOW)).status).toBe("passed");
  });

  it("is Unknown without a chain clock, never a guess", () => {
    expect(countdown(NOW + 1n, null, Number(NOW))).toEqual({
      status: "unknown",
      reason: "the latest block timestamp could not be read",
    });
  });
});

describe("chipFor", () => {
  it("gives every chip text, and never colour alone", () => {
    expect(chipFor(deal({ role: "lender", loan: loan({ state: "Proposed" }) }), CLOCK)).toEqual({
      label: "Waiting on you",
      tone: "good",
    });
    expect(
      chipFor(deal({ role: "borrower", loan: loan({ state: "Proposed" }) }), CLOCK).label,
    ).toBe("Waiting on them");
    expect(chipFor(deal({ loan: loan({ state: "Active" }) }), CLOCK).label).toBe("Active");
    expect(chipFor(deal({ loan: loan({ state: "Repaid" }) }), CLOCK).label).toBe("Closed");
    expect(chipFor(deal({ unknownReason: "rpc down" }), CLOCK).label).toBe("Unknown");
  });

  it("marks an active loan past its grace window Overdue", () => {
    const overdue = loan({
      state: "Active",
      terms: terms({ dueDate: NOW - 10n, graceSeconds: 5n }),
    });
    expect(chipFor(deal({ loan: overdue }), CLOCK).label).toBe("Overdue");
  });

  it("marks a received negotiation Waiting on you", () => {
    const d = deal({
      loan: null,
      role: "lender",
      negotiation: {
        requestId: "req-1",
        direction: "received",
        borrowerW: "qor1b",
        lenderW: "qor1l",
        offer: null,
        receivedAt: "2026-11-30T00:00:00Z",
        verified: false,
      },
    });
    expect(chipFor(d, CLOCK).label).toBe("Waiting on you");
  });
});

describe("mergeDeals", () => {
  it("links a negotiation only when the offer's loan id matches a chain loan", () => {
    const chainLoan = loan({ loanId: `0x${"aa".repeat(32)}` });
    const linked = mergeDeals(
      [chainLoan],
      [negotiationItem()],
      [offer({ loanId: chainLoan.loanId })],
      BORROWER,
    );
    expect(linked).toHaveLength(1);
    expect(linked[0]?.loanId).toBe(chainLoan.loanId);
    expect(linked[0]?.role).toBe("borrower");

    const unlinked = mergeDeals(
      [loan({ loanId: `0x${"bb".repeat(32)}` })],
      [negotiationItem()],
      [offer({ loanId: `0x${"cc".repeat(32)}` })],
      BORROWER,
    );
    expect(unlinked).toHaveLength(2);
    expect(unlinked.filter((entry) => entry.onChain)).toHaveLength(1);
    expect(unlinked.find((entry) => !entry.onChain)?.requestId).toBe("req-1");
  });

  it("keeps a negotiation unlinked when its offer was not opened", () => {
    const deals = mergeDeals(
      [loan({ loanId: `0x${"dd".repeat(32)}` })],
      [negotiationItem()],
      [offer({ verified: false, terms: null, loanId: null })],
      BORROWER,
    );
    expect(deals.find((entry) => !entry.onChain)?.loanId).toBeNull();
  });

  it("derives roles for a negotiation without terms from the records", () => {
    const item = negotiationItem({ kind: "request", direction: "received" });
    const deals = mergeDeals([], [item], [], null);
    expect(deals).toHaveLength(1);
    expect(deals[0]?.role).toBe("neither");
  });
});

describe("attentionItems: borrower rules", () => {
  it("asks for a review when an offer is verified and eligible", () => {
    const items = attentionItems(
      [
        deal({
          loan: null,
          onChain: false,
          role: "borrower",
          negotiation: {
            requestId: "req-1",
            direction: "received",
            borrowerW: "qor1b",
            lenderW: "qor1l",
            offer: offer({ eligible: true }),
            receivedAt: "2026-11-30T00:00:00Z",
            verified: true,
          },
        }),
      ],
      BORROWER,
      CLOCK,
    );
    expect(items.map((entry) => entry.title)).toEqual(["Review the offer"]);
  });

  it("names the failed checks when an offer is not eligible", () => {
    const items = attentionItems(
      [
        deal({
          loan: null,
          onChain: false,
          role: "borrower",
          negotiation: {
            requestId: "req-1",
            direction: "received",
            borrowerW: "qor1b",
            lenderW: "qor1l",
            offer: offer({ eligible: false, failedChecks: 2 }),
            receivedAt: "2026-11-30T00:00:00Z",
            verified: true,
          },
        }),
      ],
      BORROWER,
      CLOCK,
    );
    expect(items[0]?.title).toBe("The offer does not meet your limits");
    expect(items[0]?.action).toContain("2 checks failed");
  });

  it("asks the borrower to propose once both confirmations verify", () => {
    const items = attentionItems(
      [
        deal({
          onChain: false,
          loan: null,
          role: "borrower",
          confirmations: {
            borrower: "verified",
            lender: "verified",
          },
          negotiation: {
            requestId: "req-1",
            direction: "received",
            borrowerW: "qor1b",
            lenderW: "qor1l",
            offer: offer({ terms: terms() }),
            receivedAt: "2026-11-30T00:00:00Z",
            verified: true,
          },
        }),
      ],
      BORROWER,
      CLOCK,
    );
    expect(items.map((entry) => entry.title)).toContain("Propose the loan");
  });

  it("asks for a claim with the claim deadline while Funded", () => {
    const items = attentionItems(
      [deal({ role: "borrower", loan: loan({ state: "Funded" }) })],
      BORROWER,
      CLOCK,
    );
    expect(items[0]?.title).toMatch(/^Claim your funds before about 1d/);
  });

  it("shows a repayment due within 72 hours", () => {
    const items = attentionItems(
      [
        deal({
          role: "borrower",
          loan: loan({ state: "Active", terms: terms({ dueDate: NOW + 3_600n }) }),
        }),
      ],
      BORROWER,
      CLOCK,
    );
    expect(items[0]?.title).toMatch(/^Repayment due in about 1h/);
  });

  it("shows grace remaining when overdue and inside grace", () => {
    const items = attentionItems(
      [
        deal({
          role: "borrower",
          loan: loan({
            state: "Active",
            terms: terms({ dueDate: NOW - 3_600n, graceSeconds: 7_200n }),
          }),
        }),
      ],
      BORROWER,
      CLOCK,
    );
    expect(items[0]?.title).toMatch(/^Overdue: grace ends in about 1h/);
  });

  it("tells a defaulted borrower they can still repay", () => {
    const items = attentionItems(
      [deal({ role: "borrower", loan: loan({ state: "Defaulted" }) })],
      BORROWER,
      CLOCK,
    );
    expect(items.map((entry) => entry.title)).toContain("Defaulted: you can still repay");
  });

  it("flags a proposal past its funding deadline", () => {
    const items = attentionItems(
      [deal({ role: "borrower", loan: loan({ state: "Proposed" }) })],
      BORROWER,
      CLOCK,
    );
    expect(items.map((entry) => entry.title)).toContain(
      "Funding deadline passed: cancel or expire",
    );
  });
});

describe("attentionItems: lender rules", () => {
  it("asks for a review of a received request", () => {
    const items = attentionItems(
      [
        deal({
          loan: null,
          onChain: false,
          role: "lender",
          negotiation: {
            requestId: "req-1",
            direction: "received",
            borrowerW: "qor1b",
            lenderW: "qor1l",
            offer: null,
            receivedAt: "2026-11-30T00:00:00Z",
            verified: false,
          },
        }),
      ],
      LENDER,
      CLOCK,
    );
    expect(items[0]?.title).toBe("Review the request");
  });

  it("asks to confirm when the borrower has confirmed a sent offer", () => {
    const items = attentionItems(
      [
        deal({
          onChain: false,
          loan: null,
          role: "lender",
          confirmations: {
            borrower: "verified",
            lender: "missing",
          },
          negotiation: {
            requestId: "req-1",
            direction: "sent",
            borrowerW: "qor1b",
            lenderW: "qor1l",
            offer: offer({ terms: terms() }),
            receivedAt: "2026-11-30T00:00:00Z",
            verified: true,
          },
        }),
      ],
      LENDER,
      CLOCK,
    );
    expect(items.map((entry) => entry.title)).toContain("Confirm the agreement");
  });

  it("asks to fund only when the signed terms match", () => {
    const items = attentionItems(
      [deal({ role: "lender", termsMatch: true, loan: loan({ state: "Proposed" }) })],
      LENDER,
      CLOCK,
    );
    expect(items[0]?.title).toMatch(/^Approve and fund before passed$/);
  });

  it("refuses to fund on a terms mismatch", () => {
    const items = attentionItems(
      [deal({ role: "lender", termsMatch: false, loan: loan({ state: "Proposed" }) })],
      LENDER,
      CLOCK,
    );
    expect(items[0]?.title).toBe("Terms differ from the signed agreement: do not fund");
  });

  it("offers a refund after the claim deadline", () => {
    const items = attentionItems(
      [
        deal({
          role: "lender",
          loan: loan({
            state: "Funded",
            terms: terms({ claimDeadline: NOW - 1n }),
          }),
        }),
      ],
      LENDER,
      CLOCK,
    );
    expect(items.map((entry) => entry.title)).toContain("Refund available");
  });

  it("shows a withdrawal only when there is something to withdraw", () => {
    const withMoney = attentionItems(
      [deal({ role: "lender", loan: loan({ withdrawable: 250_000n }) })],
      LENDER,
      CLOCK,
    );
    expect(withMoney.map((entry) => entry.title)).toContain("Withdraw 0.25 FUSD");
    const withoutMoney = attentionItems([deal({ role: "lender" })], LENDER, CLOCK);
    expect(withoutMoney.some((entry) => entry.title.startsWith("Withdraw"))).toBe(false);
  });

  it("offers mark-default only past due plus grace", () => {
    const items = attentionItems(
      [
        deal({
          role: "lender",
          loan: loan({
            state: "Active",
            terms: terms({ dueDate: NOW - 10_000n, graceSeconds: 1n }),
          }),
        }),
      ],
      LENDER,
      CLOCK,
    );
    expect(items.map((entry) => entry.title)).toContain("Mark default available");
  });
});

describe("attentionItems: ordering and unknowns", () => {
  it("sorts by the earliest deadline, then severity", () => {
    const items = attentionItems(
      [
        deal({
          id: `0x${"01".repeat(32)}`,
          loanId: `0x${"01".repeat(32)}`,
          role: "lender",
          loan: loan({ loanId: `0x${"01".repeat(32)}`, state: "Funded" }),
          termsMatch: "unknown",
        }),
        deal({
          id: `0x${"02".repeat(32)}`,
          loanId: `0x${"02".repeat(32)}`,
          role: "lender",
          termsMatch: true,
          loan: loan({
            loanId: `0x${"02".repeat(32)}`,
            state: "Proposed",
            terms: terms({ fundingDeadline: NOW + 3_600n }),
          }),
        }),
      ],
      LENDER,
      CLOCK,
    );
    // The funding deadline is earlier than the claim deadline, so fund first.
    expect(items[0]?.title).toMatch(/^Approve and fund before about 1h/);
  });

  it("makes a failed read an Unknown item, never a guess", () => {
    const items = attentionItems(
      [deal({ role: "lender", unknownReason: "eth_getLogs failed", loan: null })],
      LENDER,
      CLOCK,
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.unknown).toBe(true);
    expect(items[0]?.action).toContain("eth_getLogs failed");
    expect(items[0]?.title).toBe("Unknown");
  });

  it("returns nothing without a readable wallet", () => {
    expect(attentionItems([deal()], "not-an-address", CLOCK)).toEqual([]);
  });
});

describe("kpis", () => {
  const a = loan({
    loanId: `0x${"10".repeat(32)}`,
    state: "Active",
    token: TOKEN_A,
    terms: terms({ token: TOKEN_A.address, dueDate: NOW + 100n }),
    repaid: 50_000n,
    outstanding: 1_050_000n,
    principal: 1_000_000n,
    interest: 100_000n,
    totalDue: 1_100_000n,
  });
  const b = loan({
    loanId: `0x${"11".repeat(32)}`,
    state: "Active",
    token: TOKEN_B,
    terms: terms({ token: TOKEN_B.address, dueDate: NOW + 200n }),
    repaid: 0n,
    outstanding: 2_200_000n,
    principal: 2_000_000n,
    interest: 200_000n,
    totalDue: 2_200_000n,
  });

  it("keeps borrowing amounts separate per token", () => {
    const result = kpis(
      [deal({ role: "borrower", loan: a }), deal({ role: "borrower", loan: b })],
      BORROWER,
    );
    expect(result.borrowing).toHaveLength(2);
    const fusd = result.borrowing.find((entry) => entry.token.label === "FUSD");
    const tusd = result.borrowing.find((entry) => entry.token.label === "TUSD");
    expect(fusd?.totalOutstanding).toBe(1_050_000n);
    expect(tusd?.totalOutstanding).toBe(2_200_000n);
    expect(fusd?.repaidSoFar).toBe(50_000n);
    expect(fusd?.nextDueDate).toBe(NOW + 100n);
  });

  it("keeps lending principal, interest and withdrawable separate per token", () => {
    const result = kpis(
      [deal({ role: "lender", loan: a }), deal({ role: "lender", loan: b })],
      LENDER,
    );
    const fusd = result.lending.find((entry) => entry.token.label === "FUSD");
    expect(fusd?.principalOut).toBe(1_000_000n);
    expect(fusd?.interestExpected).toBe(100_000n);
    expect(fusd?.repaidSoFar).toBe(50_000n);
    expect(fusd?.count).toBe(1);
  });

  it("does not count a negotiation as money", () => {
    const result = kpis([deal({ loan: null, role: "borrower" })], BORROWER);
    expect(result.borrowing).toEqual([]);
  });
});

describe("loan states", () => {
  it("accepts every contract state", () => {
    const states: LoanState[] = [
      "None",
      "Proposed",
      "Funded",
      "Active",
      "Defaulted",
      "Repaid",
      "Cancelled",
      "Expired",
      "Refunded",
    ];
    for (const state of states) {
      expect(chipFor(deal({ loan: loan({ state }) }), CLOCK).label).toBeTruthy();
    }
  });
});
