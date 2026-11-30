// MOCK RPC: these tests exercise the log-probe, chunking and failure paths with
// an injected request function. No chain is contacted. The real in-process
// Hardhat test lives in packages/contracts/test/discovery.test.ts.

import { describe, expect, it } from "vitest";
import {
  collectProposalLogIds,
  discoverLoans,
  isRangeTooLargeError,
  loadDeals,
  loanIdOfLog,
  probeRange,
  proposalTopics,
  type DiscoveryConfig,
  type RpcRequest,
} from "../src/index.js";

const SETTLEMENT = "0x00000000000000000000000000000000000000aa";
const BORROWER = "0x1111111111111111111111111111111111111111";

const CONFIG: DiscoveryConfig = {
  chainId: 9800,
  settlement: SETTLEMENT,
  deploymentBlock: 100,
  tokens: [
    { label: "TestUSD", address: "0x00000000000000000000000000000000000000bb", decimals: 6 },
  ],
  maxRange: 1_000,
};

const proposedLog = (loanId: string) => ({
  address: SETTLEMENT,
  topics: [
    proposalTopics("borrower", BORROWER)[0],
    loanId,
    `0x000000000000000000000000${BORROWER.slice(2)}`,
    `0x000000000000000000000000${BORROWER.slice(2)}`,
  ],
  data: "0x",
  blockNumber: "0x64",
});

describe("proposal topics", () => {
  it("builds a topic0 and one indexed party topic", () => {
    const topics = proposalTopics("borrower", BORROWER);
    // [signature, loanId(null), borrower]; the trailing lender topic is trimmed.
    expect(topics).toHaveLength(3);
    expect(topics[0]).toMatch(/^0x[0-9a-f]{64}$/);
    expect(topics[1]).toBeNull();
    expect(topics[2]).toMatch(/^0x0{24}1111111111111111111111111111111111111111$/);
    const forLender = proposalTopics("lender", BORROWER);
    expect(forLender).toHaveLength(4);
    expect(forLender[2]).toBeNull();
    expect(forLender[3]).toMatch(/^0x0{24}1111111111111111111111111111111111111111$/);
  });
});

describe("log parsing", () => {
  it("accepts a valid indexed loanId and refuses a malformed one", () => {
    expect(loanIdOfLog(proposedLog(`0x${"ab".repeat(32)}`))).toBe(`0x${"ab".repeat(32)}`);
    expect(loanIdOfLog({ topics: ["0x", "0xnothex"] })).toBeNull();
    expect(loanIdOfLog(null)).toBeNull();
    expect(loanIdOfLog({ topics: [] })).toBeNull();
  });
});

describe("the downward range probe", () => {
  it("halves the range until the RPC accepts it", async () => {
    const accepted: number[] = [];
    const request: RpcRequest = async (method, params) => {
      if (method === "eth_blockNumber") return "0x3e8"; // 1000
      if (method === "eth_getLogs") {
        const filter = (params as [{ fromBlock: string; toBlock: string }])[0];
        const span =
          Number.parseInt(filter.toBlock, 16) - Number.parseInt(filter.fromBlock, 16) + 1;
        if (span > 250) throw new Error("block range too large: maximum is 250");
        accepted.push(span);
        return [];
      }
      throw new Error(`unexpected ${method}`);
    };

    const result = await probeRange(request, CONFIG, proposalTopics("borrower", BORROWER));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 1000 -> 500 -> 250 is the first accepted range.
    expect(result.value.range).toBe(250);
    expect(accepted).toEqual([250]);
  });

  it("reports a non-range RPC error instead of halving forever", async () => {
    const request: RpcRequest = async (method) => {
      if (method === "eth_blockNumber") return "0x3e8";
      throw new Error("connection refused");
    };
    const result = await probeRange(request, CONFIG, proposalTopics("borrower", BORROWER));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain("connection refused");
  });

  it("recognises range-too-large wording", () => {
    expect(isRangeTooLargeError(new Error("query exceeds max block range"))).toBe(true);
    expect(isRangeTooLargeError(new Error("too many results"))).toBe(true);
    expect(isRangeTooLargeError(new Error("invalid sender"))).toBe(false);
  });
});

describe("chunked collection", () => {
  it("fetches every chunk with the forced small range and deduplicates", async () => {
    const loanId = `0x${"cd".repeat(32)}`;
    const ranges: Array<[number, number]> = [];
    const request: RpcRequest = async (method, params) => {
      if (method !== "eth_getLogs") throw new Error(`unexpected ${method}`);
      const filter = (params as [{ fromBlock: string; toBlock: string }])[0];
      const from = Number.parseInt(filter.fromBlock, 16);
      const to = Number.parseInt(filter.toBlock, 16);
      ranges.push([from, to]);
      // Return the same loan in two chunks: deduplication must keep one.
      return from <= 110 && to >= 105 ? [proposedLog(loanId)] : [];
    };

    const result = await collectProposalLogIds(
      request,
      CONFIG,
      proposalTopics("borrower", BORROWER),
      { range: 10, latestBlock: 130 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.loanIds).toEqual([loanId]);
    // 100..109, 110..119, 120..129, 130..130
    expect(ranges).toEqual([
      [100, 109],
      [110, 119],
      [120, 129],
      [130, 130],
    ]);
  });

  it("treats a malformed log as MALFORMED_LOGS, never as an empty list", async () => {
    const request: RpcRequest = async () => [{ topics: ["0xdeadbeef"] }];
    const result = await collectProposalLogIds(request, CONFIG, ["0x00"], {
      range: 10,
      latestBlock: 100,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("MALFORMED_LOGS");
  });

  it("treats a non-array response as MALFORMED_LOGS", async () => {
    const request: RpcRequest = async () => ({ not: "an array" });
    const result = await collectProposalLogIds(request, CONFIG, ["0x00"], {
      range: 10,
      latestBlock: 100,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("MALFORMED_LOGS");
  });
});

describe("loadDeals (MOCK relay, labelled)", () => {
  it("shows relay negotiations as deals when the chain is UNKNOWN", async () => {
    const relay = {
      getInbox: async () => ({
        ok: true as const,
        value: [
          {
            id: "env-1",
            kind: "offer" as const,
            loanRef: "req-1",
            senderW: "qor1sender",
            recipientW: "qor1recipient",
            createdAt: "2026-11-30T00:00:00Z",
          },
        ],
      }),
      getOutbox: async () => ({ ok: true as const, value: [] }),
    };
    const result = await loadDeals({
      me: BORROWER,
      walletW: "qor1recipient",
      config: { ...CONFIG, deploymentBlock: null },
      deps: { request: async () => null, relay },
    });
    expect(result.status).toBe("unknown");
    expect(result.code).toBe("NO_DEPLOYMENT_BLOCK");
    expect(result.deals).toHaveLength(1);
    expect(result.deals[0]?.onChain).toBe(false);
    expect(result.deals[0]?.requestId).toBe("req-1");
  });
});

describe("discoverLoans failures are typed UNKNOWN", () => {
  it("refuses without a wallet", async () => {
    const result = await discoverLoans(null, CONFIG, { request: async () => null });
    expect(result.status).toBe("unknown");
    if (result.status !== "unknown") return;
    expect(result.code).toBe("NO_WALLET");
  });

  it("refuses without a settlement address", async () => {
    const result = await discoverLoans(
      BORROWER,
      { ...CONFIG, settlement: null },
      {
        request: async () => null,
      },
    );
    expect(result.status === "unknown" && result.code).toBe("NOT_DEPLOYED");
  });

  it("refuses without a deployment block and says to record it", async () => {
    const result = await discoverLoans(
      BORROWER,
      { ...CONFIG, deploymentBlock: null },
      {
        request: async () => null,
      },
    );
    expect(result.status).toBe("unknown");
    if (result.status !== "unknown") return;
    expect(result.code).toBe("NO_DEPLOYMENT_BLOCK");
    expect(result.reason.toLowerCase()).toContain("record the settlement deployment block");
  });

  it("reports an RPC failure as UNKNOWN", async () => {
    const request: RpcRequest = async () => {
      throw new Error("socket hang up");
    };
    const result = await discoverLoans(BORROWER, CONFIG, { request });
    expect(result.status).toBe("unknown");
    if (result.status !== "unknown") return;
    expect(result.code).toBe("RPC_ERROR");
    expect(result.reason).toContain("socket hang up");
  });
});
