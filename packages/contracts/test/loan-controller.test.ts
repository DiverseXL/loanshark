// The loan controller against the REAL in-process Hardhat network.
//
// Real contracts, real TestUSD, real transactions and receipts. The only
// non-chain piece is the injected confirmation verifier, which returns a
// LABELLED stub: the real relay confirmation flow is covered by
// apps/web/test/negotiation-simulation.test.ts. The wallet's user prompt is
// replaced by the in-process node signing locally.
//
// Fault injection (a wallet rejection, a receipt timeout, a reverted receipt and
// an RPC failure) is a MOCK provider wrapper around the same real network; those
// cases are labelled MOCK in their test names.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { bech32 } from "@scure/base";
import { maxUint256 } from "viem";
import { commitmentOf, type Terms as AgreementTerms } from "@loanshark/agreement";
import {
  LoanController,
  type LoanControllerConfig,
  type LoanRead,
  type LoanStateView,
} from "@loanshark/loan-controller";
import { deployWorld, makeTerms, ONE_USD, type World } from "./support.js";

type Net = Awaited<ReturnType<typeof network.create>>;
type Hex = `0x${string}`;

/** Encodes 20 address bytes as the canonical qor1 form the guard decodes. */
function qor1Of(address: Hex): string {
  const hex = address.slice(2).toLowerCase();
  const bytes = Uint8Array.from(hex.match(/../g)?.map((pair) => Number.parseInt(pair, 16)) ?? []);
  return bech32.encode("qor", bech32.toWords(bytes));
}

interface Harness {
  net: Net;
  world: World;
  chainId: number;
  settlement: Hex;
  config: LoanControllerConfig;
  setAccount: (address: Hex) => void;
  current: () => Hex;
  sends: number;
  sendCount: () => number;
  provider: (method: string, params: unknown[]) => Promise<unknown>;
}

async function harness(account: "borrower" | "lender" = "borrower"): Promise<Harness> {
  const net = await network.create();
  const world = await deployWorld(net);
  const chainId = Number(await net.provider.request({ method: "eth_chainId", params: [] }));
  let active: Hex = world[account].account.address;
  const h: Harness = {
    net,
    world,
    chainId,
    settlement: world.settlement.address,
    config: {
      chainId,
      settlement: world.settlement.address,
      tokens: [{ label: "TestUSD", address: world.token.address, decimals: 6 }],
    },
    setAccount: (address) => {
      active = address;
    },
    current: () => active,
    sends: 0,
    sendCount: () => h.sends,
    provider: async (method, params) => {
      if (method === "eth_accounts") return [active];
      if (method === "eth_sendTransaction") h.sends += 1;
      return net.provider.request({ method, params } as never);
    },
  };
  return h;
}

interface Faults {
  verify?: () => Promise<{ verified: boolean; reason?: string }>;
  chainId?: number;
  attempts?: number;
  transactionFailure?: unknown;
  receiptPlan?: Array<unknown | Error>;
}

function controller(h: Harness, faults: Faults = {}): LoanController {
  const queue = faults.receiptPlan === undefined ? null : [...faults.receiptPlan];
  return new LoanController(
    { ...h.config, ...(faults.chainId === undefined ? {} : { chainId: faults.chainId }) },
    {
      request: async (method, params) => {
        if (method === "eth_sendTransaction" && faults.transactionFailure !== undefined) {
          throw faults.transactionFailure;
        }
        if (method === "eth_getTransactionReceipt" && queue !== null) {
          const next = queue.length > 0 ? queue.shift() : null;
          if (next instanceof Error) throw next;
          return next;
        }
        return h.provider(method, params);
      },
      nativeAccount: async () => qor1Of(h.current()),
      verifyConfirmations: async (loanId) => ({
        loanId,
        borrower: { verified: true },
        lender: faults.verify === undefined ? { verified: true } : await faults.verify(),
      }),
      sleep: async () => undefined,
      receiptPoll: { attempts: faults.attempts ?? 3, intervalMs: 0 },
      timeoutMs: 5_000,
    },
  );
}

/** JSON with BigInt rendered as a decimal string, for assertion messages. */
function show(value: unknown): string {
  return JSON.stringify(value, (_key, inner) =>
    typeof inner === "bigint" ? inner.toString(10) : inner,
  );
}

const walletsOf = (h: Harness) => ({
  borrowerW: qor1Of(h.world.borrower.account.address),
  lenderW: qor1Of(h.world.lender.account.address),
});

async function freshTerms(h: Harness): Promise<AgreementTerms> {
  return makeTerms({
    borrower: h.world.borrower,
    lender: h.world.lender,
    token: h.world.token.address,
    now: BigInt(await h.net.networkHelpers.time.latest()),
  }) as unknown as AgreementTerms;
}

const okLoan = (result: unknown): LoanStateView | null => {
  const typed = result as { status: string; loan: LoanRead | null };
  return typed.status === "confirmed" && typed.loan !== null && typed.loan.status === "ok"
    ? typed.loan.loan
    : null;
};

describe("LoanController on the in-process Hardhat network (REAL chain)", async function () {
  it("runs propose, exact approval, fund, claim, two partial repayments, a final repayment, withdraw and Repaid", async function () {
    const h = await harness("borrower");
    const { world } = h;
    const borrower = world.borrower.account.address;
    const lender = world.lender.account.address;

    await world.token.write.approve([h.settlement, 0n], { account: world.borrower.account });
    await world.token.write.approve([h.settlement, 0n], { account: world.lender.account });

    const terms = await freshTerms(h);
    const loanId = commitmentOf(terms, {
      chainId: BigInt(h.chainId),
      verifyingContract: h.settlement,
    });
    const control = controller(h);

    const proposed = await control.propose({ terms, ...walletsOf(h) });
    assert.equal(proposed.status, "confirmed", show(proposed));
    assert.equal(okLoan(proposed)?.state, "Proposed");

    // The lender approves the exact principal, then funds.
    h.setAccount(lender);
    const approval = await control.approveExact({
      token: world.token.address,
      amount: terms.principal,
    });
    assert.equal(approval.status, "confirmed", show(approval));
    assert.equal(approval.status === "confirmed" ? approval.allowance : null, terms.principal);

    const funded = await control.fund({ loanId, terms, ...walletsOf(h) });
    assert.equal(funded.status, "confirmed", show(funded));
    assert.equal(okLoan(funded)?.state, "Funded");

    h.setAccount(borrower);
    const claimed = await control.claim(loanId);
    assert.equal(claimed.status, "confirmed", show(claimed));
    assert.equal(okLoan(claimed)?.state, "Active");

    const totalDue = terms.principal + terms.interest;
    const first = 400n * ONE_USD;
    const firstApproval = await control.approveExact({ token: world.token.address, amount: first });
    assert.equal(firstApproval.status, "confirmed", show(firstApproval));
    const repaidOnce = await control.repay(loanId, first);
    assert.equal(repaidOnce.status, "confirmed", show(repaidOnce));
    assert.equal(okLoan(repaidOnce)?.outstanding, totalDue - first);

    const second = 250n * ONE_USD;
    await control.approveExact({ token: world.token.address, amount: second });
    const repaidTwice = await control.repay(loanId, second);
    assert.equal(repaidTwice.status, "confirmed", show(repaidTwice));
    assert.equal(okLoan(repaidTwice)?.outstanding, totalDue - first - second);

    h.setAccount(lender);
    const withdrew = await control.withdraw(loanId);
    assert.equal(withdrew.status, "confirmed", show(withdrew));
    assert.equal(okLoan(withdrew)?.withdrawable, 0n);

    h.setAccount(borrower);
    const rest = totalDue - first - second;
    await control.approveExact({ token: world.token.address, amount: rest });
    const final = await control.repay(loanId, rest);
    assert.equal(final.status, "confirmed", show(final));
    assert.equal(okLoan(final)?.state, "Repaid");
    assert.equal(okLoan(final)?.outstanding, 0n);

    h.setAccount(lender);
    const last = await control.withdraw(loanId);
    assert.equal(last.status, "confirmed", show(last));
    assert.equal(okLoan(last)?.withdrawable, 0n);
    assert.equal(h.sendCount() > 0, true);
  });

  it("refuses fund when the signed terms differ from the on-chain terms by one field", async function () {
    const h = await harness("borrower");
    const { world } = h;
    const terms = await freshTerms(h);
    const loanId = commitmentOf(terms, {
      chainId: BigInt(h.chainId),
      verifyingContract: h.settlement,
    });

    const proposed = await controller(h).propose({ terms, ...walletsOf(h) });
    assert.equal(proposed.status, "confirmed", show(proposed));

    h.setAccount(world.lender.account.address);
    const tampered = { ...terms, interest: terms.interest + 1n } as AgreementTerms;
    const before = h.sendCount();
    const funded = await controller(h).fund({ loanId, terms: tampered, ...walletsOf(h) });
    assert.equal(funded.status, "blocked", show(funded));
    assert.equal(funded.status === "blocked" ? funded.reason.code : null, "COMMITMENT_MISMATCH");
    assert.equal(h.sendCount(), before, "nothing was sent");
  });

  it("refuses fund when the signed terms name other parties than the loan", async function () {
    const h = await harness("borrower");
    const { world } = h;
    const terms = await freshTerms(h);
    const loanId = commitmentOf(terms, {
      chainId: BigInt(h.chainId),
      verifyingContract: h.settlement,
    });
    await controller(h).propose({ terms, ...walletsOf(h) });

    h.setAccount(world.lender.account.address);
    const before = h.sendCount();
    const funded = await controller(h).fund({
      loanId,
      terms,
      borrowerW: qor1Of(world.lender.account.address),
      lenderW: qor1Of(world.lender.account.address),
    });
    assert.equal(funded.status, "blocked", show(funded));
    assert.equal(funded.status === "blocked" ? funded.reason.code : null, "PARTIES_MISMATCH");
    assert.equal(h.sendCount(), before);
  });

  it("refuses propose when only one confirmation verifies", async function () {
    const h = await harness("borrower");
    const before = h.sendCount();
    const result = await controller(h, {
      verify: async () => ({ verified: false, reason: "the lender confirmation did not verify" }),
    }).propose({ terms: await freshTerms(h), ...walletsOf(h) });
    assert.equal(result.status, "blocked", show(result));
    assert.equal(result.status === "blocked" ? result.reason.code : null, "CONFIRMATIONS_MISSING");
    assert.equal(h.sendCount(), before);
  });

  it("refuses an action from an account that is not the named party", async function () {
    const h = await harness("borrower");
    h.setAccount(h.world.outsider.account.address);
    const result = await controller(h).propose({ terms: await freshTerms(h), ...walletsOf(h) });
    assert.equal(result.status, "blocked", show(result));
  });

  it("blocks with ACCOUNT_MISMATCH when the native account does not decode to the EVM account", async function () {
    const h = await harness("borrower");
    const before = h.sendCount();
    const mismatched = new LoanController(h.config, {
      request: h.provider,
      nativeAccount: async () => qor1Of(h.world.outsider.account.address),
      verifyConfirmations: async (loanId) => ({
        loanId,
        borrower: { verified: true },
        lender: { verified: true },
      }),
      sleep: async () => undefined,
      receiptPoll: { attempts: 1, intervalMs: 0 },
    });
    const result = await mismatched.propose({ terms: await freshTerms(h), ...walletsOf(h) });
    assert.equal(result.status, "blocked", show(result));
    assert.equal(result.status === "blocked" ? result.reason.code : null, "ACCOUNT_MISMATCH");
    assert.equal(h.sendCount(), before);
  });

  it("blocks on the wrong chain before any send", async function () {
    const h = await harness("borrower");
    const before = h.sendCount();
    const result = await controller(h, { chainId: 9800 }).propose({
      terms: await freshTerms(h),
      ...walletsOf(h),
    });
    assert.equal(result.status, "blocked", show(result));
    assert.equal(result.status === "blocked" ? result.reason.code : null, "PREFLIGHT_BLOCKED");
    assert.equal(h.sendCount(), before);
  });

  it("refuses an unlimited approval before any send", async function () {
    const h = await harness("lender");
    const before = h.sendCount();
    const result = await controller(h).approveExact({
      token: h.world.token.address,
      amount: maxUint256,
    });
    assert.equal(result.status, "blocked", show(result));
    assert.equal(result.status === "blocked" ? result.reason.code : null, "AMOUNT_INVALID");
    assert.equal(h.sendCount(), before);
  });

  it("sends once when two clicks arrive together", async function () {
    const h = await harness("borrower");
    const { world } = h;
    const terms = await freshTerms(h);
    const loanId = commitmentOf(terms, {
      chainId: BigInt(h.chainId),
      verifyingContract: h.settlement,
    });
    await controller(h).propose({ terms, ...walletsOf(h) });

    h.setAccount(world.lender.account.address);
    const before = h.sendCount();
    const control = controller(h);
    const [first, second] = await Promise.all([
      control.fund({ loanId, terms, ...walletsOf(h) }),
      control.fund({ loanId, terms, ...walletsOf(h) }),
    ]);
    const outcomes = [first, second]
      .map((entry) => (entry.status === "blocked" ? entry.reason.code : entry.status))
      .sort();
    assert.deepEqual(outcomes, ["BUSY", "confirmed"]);
    assert.equal(h.sendCount() - before, 1, "exactly one transaction was sent");
  });

  it("MOCK provider: preserves the wallet's exact rejection object and never retries", async function () {
    const h = await harness("borrower");
    const rejection = {
      code: 4001,
      message: "User rejected the request.",
      data: { reason: "denied" },
    };
    const before = h.sendCount();
    const result = await controller(h, { transactionFailure: rejection }).propose({
      terms: await freshTerms(h),
      ...walletsOf(h),
    });
    assert.equal(result.status, "rejected", show(result));
    assert.equal(result.status === "rejected" ? result.tx.error : null, rejection);
    assert.equal(h.sendCount(), before);
  });

  it("MOCK provider: a reverted receipt is Reverted, never success", async function () {
    const h = await harness("borrower");
    const result = await controller(h, {
      receiptPlan: [{ status: "0x0", blockNumber: "0x10" }],
    }).propose({ terms: await freshTerms(h), ...walletsOf(h) });
    assert.equal(result.status, "reverted", show(result));
  });

  it("MOCK provider: a receipt timeout is Timeout", async function () {
    const h = await harness("borrower");
    const result = await controller(h, { attempts: 2, receiptPlan: [null, null] }).propose({
      terms: await freshTerms(h),
      ...walletsOf(h),
    });
    assert.equal(result.status, "timeout", show(result));
  });

  it("MOCK provider: an RPC failure during the receipt poll is Unknown", async function () {
    const h = await harness("borrower");
    const result = await controller(h, {
      receiptPlan: [new Error("connection reset")],
    }).propose({ terms: await freshTerms(h), ...walletsOf(h) });
    assert.equal(result.status, "unknown", show(result));
  });
});
