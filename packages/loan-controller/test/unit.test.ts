// Pure unit tests for the loan controller modules that need no chain.
//
// The inter-chain behaviour is covered by the REAL in-process Hardhat suite in
// packages/contracts/test/loan-controller.test.ts. This file covers the pure
// guard, the terms diff and the fail-closed read.

import { describe, expect, it } from "vitest";
import { diffTerms, evaluateGuard, readLoan } from "../src/index.js";
import type { LoanControllerConfig, Terms } from "../src/index.js";

// The Step 11a account: its canonical qor1 form decodes to this EVM address.
const W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";
const EVM = "0xbdbe07400e9e07b4e0bbf795bc7ecd4e6028882c";

describe("the account identity guard", () => {
  it("matches when the bech32 payload equals eth_accounts[0], ignoring case", () => {
    const result = evaluateGuard({
      nativeAddress: W,
      evmAccounts: ["0xBDbE07400e9E07B4E0BBf795bC7ecd4E6028882c"],
    });
    expect(result.status).toBe("match");
  });

  it("reports ACCOUNT_MISMATCH when the two addresses differ", () => {
    const result = evaluateGuard({
      nativeAddress: W,
      evmAccounts: ["0x0000000000000000000000000000000000000001"],
    });
    expect(result.status).toBe("account-mismatch");
    expect(result.status === "account-mismatch" ? result.message : "").toContain(
      "ACCOUNT_MISMATCH",
    );
  });

  it("is unreadable, never a match, for a bad checksum", () => {
    const broken = `${W.slice(0, -1)}${W.endsWith("n") ? "m" : "n"}`;
    const result = evaluateGuard({ nativeAddress: broken, evmAccounts: [EVM] });
    expect(result.status).toBe("unreadable");
  });

  it("is unreadable when no EVM account was reported", () => {
    expect(evaluateGuard({ nativeAddress: W, evmAccounts: [] }).status).toBe("unreadable");
    expect(evaluateGuard({ nativeAddress: W, evmAccounts: null }).status).toBe("unreadable");
  });
});

const terms = (overrides: Partial<Terms> = {}): Terms => ({
  borrower: "0x0000000000000000000000000000000000000001",
  lender: "0x0000000000000000000000000000000000000002",
  token: "0x0000000000000000000000000000000000000003",
  principal: 1_000n,
  interest: 50n,
  dueDate: 10_000n,
  graceSeconds: 300n,
  fundingDeadline: 5_000n,
  claimDeadline: 9_000n,
  salt: `0x${"11".repeat(32)}`,
  ...overrides,
});

describe("diffTerms", () => {
  it("returns null for identical terms, ignoring address case", () => {
    expect(diffTerms(terms(), terms())).toBeNull();
    expect(
      diffTerms(terms(), terms({ borrower: "0x0000000000000000000000000000000000000001" })),
    ).toBeNull();
  });

  it("names the first differing field", () => {
    expect(diffTerms(terms(), terms({ interest: 51n }))).toBe("interest");
    expect(diffTerms(terms(), terms({ salt: `0x${"22".repeat(32)}` }))).toBe("salt");
  });
});

const config: LoanControllerConfig = {
  chainId: 9800,
  settlement: "0x0000000000000000000000000000000000000009",
  tokens: [],
};

describe("readLoan fails closed", () => {
  const loanId = `0x${"aa".repeat(32)}` as const;

  it("is not-deployed when the config has no settlement", async () => {
    const result = await readLoan({ ...config, settlement: null }, async () => "0x0", loanId);
    expect(result.status).toBe("not-deployed");
  });

  it("is unknown, not a state, when the RPC read throws", async () => {
    const result = await readLoan(
      config,
      async () => {
        throw new Error("connection refused");
      },
      loanId,
    );
    expect(result.status).toBe("unknown");
  });

  it("is unknown when stateOf returns a malformed value", async () => {
    const result = await readLoan(config, async () => "0xzz", loanId);
    expect(result.status).toBe("unknown");
  });
});
