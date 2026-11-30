// Loan discovery against the REAL in-process Hardhat network.
//
// Real contracts, real TestUSD, real transactions and receipts. Two loans are
// proposed in opposite directions between A and B, fund/claim/repay steps run,
// and discovery is asserted for A, B and a stranger. The relay half is not part
// of this test; it is a MOCK in the web tests and is labelled there.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { commitmentOf, type Terms as AgreementTerms } from "@loanshark/agreement";
import { deriveRole, mergeDeals, type ChainLoan } from "@loanshark/dashboard-model";
import {
  discoverLoans,
  fetchActivity,
  type DiscoveryConfig,
  type RpcRequest,
} from "@loanshark/loan-discovery";
import { deployWorld, makeTerms, ONE_USD } from "./support.js";

type Net = Awaited<ReturnType<typeof network.create>>;

const requestOf =
  (net: Net): RpcRequest =>
  (method, params) =>
    net.provider.request({ method, params } as never);

/** JSON with BigInt rendered as a decimal string, for assertion messages. */
const show = (value: unknown): string =>
  JSON.stringify(value, (_key, inner) => (typeof inner === "bigint" ? inner.toString(10) : inner));

describe("loan discovery on the in-process Hardhat network (REAL chain)", async function () {
  const net = await network.create();
  const world = await deployWorld(net);
  const request = requestOf(net);
  const chainId = Number(
    await net.provider.request({ method: "eth_chainId", params: [] } as never),
  );
  const deploymentBlock = Number(
    await net.provider.request({ method: "eth_blockNumber", params: [] } as never),
  );
  const config: DiscoveryConfig = {
    chainId,
    settlement: world.settlement.address,
    deploymentBlock,
    tokens: [{ label: "TestUSD", address: world.token.address, decimals: 6 }],
    maxRange: 100,
  };

  const a = world.borrower; // account A
  const b = world.lender; // account B
  const stranger = world.outsider.account.address;
  const domain = { chainId: BigInt(chainId), verifyingContract: world.settlement.address };

  let loanId1: `0x${string}`;
  let loanId2: `0x${string}`;

  it("proposes loan 1 (A borrower, B lender) and loan 2 (B borrower, A lender), then moves both", async function () {
    const now = BigInt(await net.networkHelpers.time.latest());
    const terms1 = makeTerms({
      borrower: a,
      lender: b,
      token: world.token.address,
      now,
    }) as unknown as AgreementTerms;
    const terms2 = makeTerms({
      borrower: b,
      lender: a,
      token: world.token.address,
      now,
    }) as unknown as AgreementTerms;
    loanId1 = commitmentOf(terms1, domain);
    loanId2 = commitmentOf(terms2, domain);

    await world.settlement.write.proposeLoan([terms1], { account: a.account });
    await world.settlement.write.proposeLoan([terms2], { account: b.account });

    // Loan 1: fund, claim, one partial repayment.
    await world.settlement.write.fund([loanId1], { account: b.account });
    await world.settlement.write.claim([loanId1], { account: a.account });
    await world.settlement.write.repay([loanId1, 200n * ONE_USD], { account: a.account });

    // Loan 2: fund only, so it stays Funded.
    await world.settlement.write.fund([loanId2], { account: a.account });

    assert.notEqual(loanId1, loanId2);
  });

  it("discovers exactly A's two loans, with A's roles and states", async function () {
    const result = await discoverLoans(a.account.address, config, { request });
    assert.equal(result.status, "ok", show(result));
    if (result.status !== "ok") return;

    assert.equal(result.loans.length, 2);
    assert.ok(result.range <= 100 && result.range >= 1);

    const byId = new Map(result.loans.map((entry) => [entry.loanId, entry] as const));
    const first = byId.get(loanId1);
    const second = byId.get(loanId2);
    assert.equal(first?.status, "ok");
    assert.equal(second?.status, "ok");
    if (first?.status !== "ok" || second?.status !== "ok") return;

    assert.equal(first.loan.state, "Active");
    assert.equal(second.loan.state, "Funded");
    assert.equal(deriveRole(a.account.address, first.loan.terms), "borrower");
    assert.equal(deriveRole(a.account.address, second.loan.terms), "lender");
    assert.equal(first.loan.repaid, 200n * ONE_USD);
    assert.equal(first.loan.outstanding, first.loan.totalDue - 200n * ONE_USD);
  });

  it("discovers the same two loans for B, with the roles swapped", async function () {
    const result = await discoverLoans(b.account.address, config, { request });
    assert.equal(result.status, "ok", show(result));
    if (result.status !== "ok") return;
    assert.equal(result.loans.length, 2);
    const loans = result.loans
      .filter((entry): entry is Extract<typeof entry, { status: "ok" }> => entry.status === "ok")
      .map((entry) => entry.loan);
    assert.equal(
      deriveRole(b.account.address, loans.find((loan) => loan.loanId === loanId1)!.terms),
      "lender",
    );
    assert.equal(
      deriveRole(b.account.address, loans.find((loan) => loan.loanId === loanId2)!.terms),
      "borrower",
    );
  });

  it("discovers nothing for a stranger, without an error", async function () {
    const result = await discoverLoans(stranger, config, { request });
    assert.equal(result.status, "ok", JSON.stringify(result));
    if (result.status !== "ok") return;
    assert.deepEqual(result.loans, []);
  });

  it("builds event-derived timelines newest first, with block times", async function () {
    const activity = await fetchActivity(loanId1, config, { request });
    assert.equal(activity.status, "ok", show(activity));
    if (activity.status !== "ok") return;
    assert.deepEqual(
      activity.events.map((event) => event.event),
      ["RepaymentMade", "LoanClaimed", "LoanFunded", "LoanProposed"],
    );
    for (const event of activity.events) {
      assert.equal(typeof event.blockTime, "bigint");
    }
  });

  it("merges discovery into deals with the right roles and no relay data", async function () {
    const result = await discoverLoans(a.account.address, config, { request });
    assert.equal(result.status, "ok");
    if (result.status !== "ok") return;
    const loans = result.loans
      .filter((entry): entry is Extract<typeof entry, { status: "ok" }> => entry.status === "ok")
      .map((entry) => entry.loan) as ChainLoan[];
    const deals = mergeDeals(loans, [], [], a.account.address);
    assert.equal(deals.length, 2);
    assert.equal(deals.filter((deal) => deal.role === "borrower").length, 1);
    assert.equal(deals.filter((deal) => deal.role === "lender").length, 1);
  });
});
