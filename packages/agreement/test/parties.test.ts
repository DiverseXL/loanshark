// Party consistency between the qor1 wallet addresses in the request/offer and
// the 0x addresses in the contract terms (ADR-0020 decision 6).
//
// REAL: pure local functions. The two qor1 addresses and their decoded bytes
// are the recorded values in docs/evidence/phase-11a-result.md. No chain call.

import { describe, expect, it } from "vitest";
import type { Offer, OfferRequest } from "../src/offer-evaluator.js";
import {
  checkPartiesMatchWallets,
  evaluateOffer,
  LocalOfferEvaluator,
} from "../src/offer-evaluator.js";

const BORROWER_W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";
const BORROWER_EVM = "0xbdbe07400e9e07b4e0bbf795bc7ecd4e6028882c";
const LENDER_W = "qor1385wkhky3qkjwq47t8904xrd6s82lmkfjnxxsr";
const LENDER_EVM = "0x89e8eb5ec4882d2702be59cafa986dd40eafeec9";

const REQUEST: OfferRequest = {
  borrower: BORROWER_EVM,
  token: "0x3333333333333333333333333333333333333333",
  principal: 1_000_000n,
  maxTotalCost: 1_100_000n,
  latestDueDate: 1_800_000_000n,
};

const OFFER: Offer = {
  lender: LENDER_EVM,
  token: "0x3333333333333333333333333333333333333333",
  principal: 1_000_000n,
  interest: 50_000n,
  dueDate: 1_800_000_000n,
  graceSeconds: 259_200n,
  fundingDeadline: 1_790_000_000n,
  claimDeadline: 1_795_000_000n,
};

const NOW = 1_789_000_000n;

describe("checkPartiesMatchWallets (REAL)", () => {
  it("passes when both qor1 addresses decode to the Terms addresses", () => {
    const result = checkPartiesMatchWallets(
      { borrowerW: BORROWER_W, lenderW: LENDER_W },
      BORROWER_EVM,
      LENDER_EVM,
    );
    expect(result.id).toBe("parties_match_wallets");
    expect(result.pass).toBe(true);
    expect(result.actual).toContain(BORROWER_EVM);
    expect(result.actual).toContain(LENDER_EVM);
  });

  it("fails when the borrower wallet is a different address, naming both", () => {
    const result = checkPartiesMatchWallets(
      { borrowerW: LENDER_W, lenderW: LENDER_W },
      BORROWER_EVM,
      LENDER_EVM,
    );
    expect(result.pass).toBe(false);
    expect(result.actual).toContain(`borrowerW ${LENDER_W}`);
    expect(result.explanation).toContain(BORROWER_EVM);
  });

  it("fails when the lender wallet is a different address, naming both", () => {
    const result = checkPartiesMatchWallets(
      { borrowerW: BORROWER_W, lenderW: BORROWER_W },
      BORROWER_EVM,
      LENDER_EVM,
    );
    expect(result.pass).toBe(false);
    expect(result.actual).toContain(`lenderW ${BORROWER_W}`);
    expect(result.explanation).toContain(LENDER_EVM);
  });

  it("fails on a bad checksum and says why", () => {
    const broken = `${BORROWER_W.slice(0, -1)}q`;
    const result = checkPartiesMatchWallets(
      { borrowerW: broken, lenderW: LENDER_W },
      BORROWER_EVM,
      LENDER_EVM,
    );
    expect(result.pass).toBe(false);
    expect(result.explanation).toContain("does not decode");
    expect(result.actual).toContain("checksum");
  });

  it("fails on a wrong prefix", () => {
    const wrongPrefix = `qorx${BORROWER_W.slice(4)}`;
    const result = checkPartiesMatchWallets(
      { borrowerW: wrongPrefix, lenderW: LENDER_W },
      BORROWER_EVM,
      LENDER_EVM,
    );
    expect(result.pass).toBe(false);
    expect(result.actual).toContain("does not start with qor1");
  });

  it("fails on a non-canonical uppercase address", () => {
    const result = checkPartiesMatchWallets(
      { borrowerW: BORROWER_W.toUpperCase(), lenderW: LENDER_W },
      BORROWER_EVM,
      LENDER_EVM,
    );
    expect(result.pass).toBe(false);
    expect(result.actual).toContain("not lowercase");
  });
});

describe("evaluateOffer with party wallets (REAL)", () => {
  it("is eligible only with matching wallets and appends the check", () => {
    const result = evaluateOffer(REQUEST, OFFER, NOW, {
      borrowerW: BORROWER_W,
      lenderW: LENDER_W,
    });
    expect(result.eligible).toBe(true);
    expect(result.checks.at(-1)?.id).toBe("parties_match_wallets");
    expect(result.checks.at(-1)?.pass).toBe(true);
  });

  it("makes the offer ineligible on a party mismatch", () => {
    const result = LocalOfferEvaluator.evaluate(REQUEST, OFFER, NOW, {
      borrowerW: BORROWER_W,
      lenderW: BORROWER_W,
    });
    expect(result.eligible).toBe(false);
    expect(result.checks.find((item) => item.id === "parties_match_wallets")?.pass).toBe(false);
  });

  it("keeps the legacy three-argument result free of the wallet check", () => {
    const result = evaluateOffer(REQUEST, OFFER, NOW);
    expect(result.eligible).toBe(true);
    expect(result.checks.some((item) => item.id === "parties_match_wallets")).toBe(false);
  });
});
