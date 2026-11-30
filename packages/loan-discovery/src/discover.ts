// Discovering a wallet's loans from the chain.
//
// Two `eth_getLogs` queries for LoanProposed (borrower and lender), then a
// read of each loan and its lifecycle events. A failure is typed UNKNOWN with a
// reason; it is never an empty list.

import type { ChainLoan, LoanState } from "@loanshark/dashboard-model";
import { normalizedAddress } from "@loanshark/dashboard-model";
import {
  readLatestBlockTime,
  readLoan,
  type LoanControllerConfig,
} from "@loanshark/loan-controller";
import { decodeEventLog, encodeEventTopics } from "viem";
import {
  collectProposalLogIds,
  isAddress,
  probeRange,
  SETTLEMENT_EVENTS_ABI,
  type RawLog,
} from "./logs.js";
import type {
  ActivityResult,
  ChainEvent,
  DiscoveredLoan,
  DiscoveryConfig,
  DiscoveryDeps,
  DiscoveryResult,
} from "./types.js";

const STATES: ReadonlySet<string> = new Set([
  "None",
  "Proposed",
  "Funded",
  "Active",
  "Defaulted",
  "Repaid",
  "Cancelled",
  "Expired",
  "Refunded",
]);

function controllerConfig(config: DiscoveryConfig): LoanControllerConfig {
  return {
    chainId: config.chainId,
    settlement: isAddress(config.settlement) ? config.settlement : null,
    tokens: config.tokens.map((token) => ({
      label: token.label,
      address: token.address as `0x${string}`,
      decimals: token.decimals,
    })),
  };
}

/**
 * The LoanProposed topics for one indexed party, by 0x address. Nulls keep the
 * positional filter correct: borrower is the second indexed argument (topic 2)
 * and lender the third (topic 3), so a null cannot be dropped.
 */
export function proposalTopics(party: "borrower" | "lender", address: string): (string | null)[] {
  const topics = encodeEventTopics({
    abi: SETTLEMENT_EVENTS_ABI,
    eventName: "LoanProposed",
    args:
      party === "borrower"
        ? { borrower: address as `0x${string}` }
        : { lender: address as `0x${string}` },
  });
  const list = topics as (string | null)[];
  while (list.length > 0 && list[list.length - 1] === null) list.pop();
  return list;
}

function toChainLoan(view: {
  loanId: string;
  state: string;
  terms: ChainLoan["terms"] | null;
  token: ChainLoan["token"];
  principal: bigint;
  interest: bigint;
  totalDue: bigint;
  repaid: bigint;
  outstanding: bigint;
  withdrawable: bigint;
  latestBlockTime: bigint | null;
}): ChainLoan | null {
  if (view.terms === null || !STATES.has(view.state)) return null;
  return {
    loanId: view.loanId,
    state: view.state as LoanState,
    terms: view.terms,
    token: view.token,
    principal: view.principal,
    interest: view.interest,
    totalDue: view.totalDue,
    repaid: view.repaid,
    outstanding: view.outstanding,
    withdrawable: view.withdrawable,
    latestBlockTime: view.latestBlockTime,
  };
}

/**
 * Discovers every loan the wallet is a party to, filtered by the indexed
 * borrower and lender topics from the recorded deployment block.
 */
export async function discoverLoans(
  me: string | null,
  config: DiscoveryConfig,
  deps: DiscoveryDeps,
): Promise<DiscoveryResult> {
  const evmAddress = normalizedAddress(me);
  if (evmAddress === null) {
    return {
      status: "unknown",
      code: "NO_WALLET",
      reason: "There is no readable connected wallet.",
    };
  }
  if (!isAddress(config.settlement)) {
    return {
      status: "unknown",
      code: "NOT_DEPLOYED",
      reason: "The deployment config has no settlement address.",
    };
  }
  if (config.deploymentBlock === null) {
    return {
      status: "unknown",
      code: "NO_DEPLOYMENT_BLOCK",
      reason:
        "deployment.json has no deploymentBlock. Record the settlement deployment block; discovery will not scan from block zero.",
    };
  }

  const asBorrower = proposalTopics("borrower", evmAddress);
  const probe = await probeRange(deps.request, config, asBorrower);
  if (!probe.ok) {
    return { status: "unknown", code: "RPC_ERROR", reason: probe.reason };
  }

  const asLender = proposalTopics("lender", evmAddress);
  const [borrowed, lent] = await Promise.all([
    collectProposalLogIds(deps.request, config, asBorrower, probe.value),
    collectProposalLogIds(deps.request, config, asLender, probe.value),
  ]);
  if (!borrowed.ok) return { status: "unknown", code: borrowed.code, reason: borrowed.reason };
  if (!lent.ok) return { status: "unknown", code: lent.code, reason: lent.reason };

  const ids = [...new Set([...borrowed.value.loanIds, ...lent.value.loanIds])];
  const controller = controllerConfig(config);
  const loans: DiscoveredLoan[] = [];
  for (const loanId of ids) {
    const read = await readLoan(controller, deps.request, loanId as `0x${string}`);
    if (read.status !== "ok") {
      loans.push({
        status: "unknown",
        loanId,
        reason: read.status === "not-deployed" ? read.reason : read.reason,
      });
      continue;
    }
    const chainLoan = toChainLoan(read.loan);
    if (chainLoan === null) {
      loans.push({ status: "unknown", loanId, reason: "the loan read returned no usable terms" });
      continue;
    }
    loans.push({ status: "ok", loanId, loan: chainLoan });
  }

  return {
    status: "ok",
    evmAddress,
    loans,
    range: probe.value.range,
    latestBlock: probe.value.latestBlock,
  };
}

interface BlockTimeCache {
  get(blockNumber: bigint): Promise<bigint | null>;
}

function blockTimes(request: DiscoveryDeps["request"]): BlockTimeCache {
  const cache = new Map<string, Promise<bigint | null>>();
  return {
    get(blockNumber) {
      const key = blockNumber.toString(16);
      const existing = cache.get(key);
      if (existing !== undefined) return existing;
      const pending = (async (): Promise<bigint | null> => {
        try {
          const block = await request("eth_getBlockByNumber", [`0x${key}`, false]);
          if (typeof block !== "object" || block === null) return null;
          const timestamp = (block as Record<string, unknown>)["timestamp"];
          if (typeof timestamp !== "string") return null;
          return BigInt(timestamp);
        } catch {
          return null;
        }
      })();
      cache.set(key, pending);
      return pending;
    },
  };
}

/**
 * The lifecycle events for one loan, newest first, each with its block time.
 * A block time that cannot be read stays null; the event is never dropped.
 */
export async function fetchActivity(
  loanId: string,
  config: DiscoveryConfig,
  deps: DiscoveryDeps,
): Promise<ActivityResult> {
  const settlement = config.settlement;
  if (!isAddress(settlement)) {
    return {
      status: "unknown",
      code: "NOT_DEPLOYED",
      reason: "The deployment config has no settlement address.",
    };
  }
  if (config.deploymentBlock === null) {
    return {
      status: "unknown",
      code: "NO_DEPLOYMENT_BLOCK",
      reason: "deployment.json has no deploymentBlock, so the event range is unknown.",
    };
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(loanId)) {
    return { status: "unknown", code: "RPC_ERROR", reason: "the loan id is not a bytes32 value" };
  }

  const probe = await probeRange(deps.request, config, []);
  if (!probe.ok) return { status: "unknown", code: "RPC_ERROR", reason: probe.reason };
  const times = blockTimes(deps.request);
  const events: ChainEvent[] = [];

  for (
    let from = config.deploymentBlock;
    from <= probe.value.latestBlock;
    from += probe.value.range
  ) {
    const to = Math.min(from + probe.value.range - 1, probe.value.latestBlock);
    let logs: unknown;
    try {
      logs = await deps.request("eth_getLogs", [
        {
          address: settlement,
          fromBlock: `0x${from.toString(16)}`,
          toBlock: `0x${to.toString(16)}`,
          // Any event signature, filtered by the first indexed argument.
          topics: [null, loanId.toLowerCase()],
        },
      ]);
    } catch (error) {
      return {
        status: "unknown",
        code: "RPC_ERROR",
        reason: error instanceof Error ? error.message : String(error),
      };
    }
    if (!Array.isArray(logs)) {
      return { status: "unknown", code: "MALFORMED_LOGS", reason: "eth_getLogs returned no array" };
    }
    for (const log of logs as RawLog[]) {
      if (typeof log !== "object" || log === null || !Array.isArray(log.topics)) {
        return {
          status: "unknown",
          code: "MALFORMED_LOGS",
          reason: "a lifecycle log carries no topics array",
        };
      }
      let decoded: { eventName: string; args: unknown };
      try {
        decoded = decodeEventLog({
          abi: SETTLEMENT_EVENTS_ABI,
          data: (log.data ?? "0x") as `0x${string}`,
          topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
        });
      } catch {
        // Not one of the settlement's events; ignore rather than misreport.
        continue;
      }
      const blockNumber = BigInt(log.blockNumber ?? "0x0");
      events.push({
        event: decoded.eventName,
        blockNumber,
        blockTime: await times.get(blockNumber),
        args: (decoded.args ?? {}) as Record<string, unknown>,
      });
    }
  }

  events.sort((a, b) =>
    a.blockNumber === b.blockNumber ? 0 : a.blockNumber > b.blockNumber ? -1 : 1,
  );
  return { status: "ok", events };
}

/** The latest block timestamp, or null when it cannot be read. */
export async function readChainNow(deps: DiscoveryDeps): Promise<bigint | null> {
  const result = await readLatestBlockTime(deps.request);
  return result.ok ? result.value : null;
}
