// `eth_getLogs` helpers: indexed party topics, the downward range probe and a
// chunked fetch. The LogSettlement events mirror the contract exactly; the
// real-chain test decodes them against the deployed contract.

import { parseAbi } from "viem";
import type { DiscoveryConfig, RpcRequest } from "./types.js";

/** The settlement events, as the contract declares them (ADR-0008). */
export const SETTLEMENT_EVENTS_ABI = parseAbi([
  "event LoanProposed(bytes32 indexed loanId, address indexed borrower, address indexed lender, address token, uint256 principal, uint256 interest, uint64 dueDate, uint64 graceSeconds, uint64 fundingDeadline, uint64 claimDeadline)",
  "event LoanFunded(bytes32 indexed loanId, address indexed lender, uint256 amount)",
  "event LoanClaimed(bytes32 indexed loanId, address indexed borrower, uint256 amount)",
  "event RepaymentMade(bytes32 indexed loanId, address indexed borrower, uint256 amount, uint256 outstandingAfter)",
  "event LenderWithdrew(bytes32 indexed loanId, address indexed lender, uint256 amount)",
  "event LoanDefaulted(bytes32 indexed loanId)",
  "event LoanRepaid(bytes32 indexed loanId)",
  "event LoanCancelled(bytes32 indexed loanId)",
  "event LoanExpired(bytes32 indexed loanId)",
  "event LoanRefunded(bytes32 indexed loanId, address indexed lender, uint256 amount)",
]);

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const HEX_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** True when an RPC error says the requested block range is too large. */
export function isRangeTooLargeError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /range|too large|too many|limit|exceed|more than|max(?:imum)? blocks|block range/i.test(
    message,
  );
}

export interface RawLog {
  readonly address?: string;
  readonly topics?: readonly string[];
  readonly data?: string;
  readonly blockNumber?: string;
}

/** Reads the indexed loanId from a LoanProposed log. Malformed -> null. */
export function loanIdOfLog(log: unknown): string | null {
  if (typeof log !== "object" || log === null) return null;
  const topics = (log as RawLog).topics;
  if (!Array.isArray(topics) || topics.length < 2) return null;
  const loanId = topics[1];
  if (typeof loanId !== "string" || !HEX32.test(loanId)) return null;
  return loanId.toLowerCase();
}

async function getLogs(request: RpcRequest, filter: Record<string, unknown>): Promise<unknown> {
  return request("eth_getLogs", [filter]);
}

async function latestBlock(request: RpcRequest): Promise<number> {
  const answer = await request("eth_blockNumber", []);
  if (typeof answer !== "string") throw new Error("eth_blockNumber returned a non-string");
  const number = Number.parseInt(answer, 16);
  if (!Number.isInteger(number) || number < 0) {
    throw new Error(`eth_blockNumber returned '${answer}', which is not a block number`);
  }
  return number;
}

export interface RangeProbe {
  readonly range: number;
  readonly latestBlock: number;
}

/**
 * Finds the largest range this RPC accepts by probing downward from
 * `config.maxRange`. A non-range error is not retried: it is reported.
 */
export async function probeRange(
  request: RpcRequest,
  config: DiscoveryConfig,
  topics: readonly (string | null)[],
): Promise<{ ok: true; value: RangeProbe } | { ok: false; reason: string }> {
  const start = config.deploymentBlock;
  const settlement = config.settlement;
  if (start === null || settlement === null) {
    return { ok: false, reason: "discovery needs a settlement address and a deployment block" };
  }

  let latest: number;
  try {
    latest = await latestBlock(request);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }

  let range = Math.max(1, config.maxRange ?? 10_000);
  while (range >= 1) {
    const to = Math.min(start + range - 1, latest);
    try {
      await getLogs(request, {
        address: settlement,
        fromBlock: `0x${start.toString(16)}`,
        toBlock: `0x${to.toString(16)}`,
        topics: [...topics],
      });
      return { ok: true, value: { range, latestBlock: latest } };
    } catch (error) {
      if (!isRangeTooLargeError(error)) {
        return { ok: false, reason: error instanceof Error ? error.message : String(error) };
      }
      range = Math.floor(range / 2);
    }
  }
  return { ok: false, reason: "the RPC rejected every block range, down to one block" };
}

export interface CollectedLogs {
  readonly loanIds: readonly string[];
}

/**
 * Fetches every chunk between the deployment block and the latest block.
 * A log without a valid indexed loanId is malformed and stops the read; it is
 * never skipped into an empty result.
 */
export async function collectProposalLogIds(
  request: RpcRequest,
  config: DiscoveryConfig,
  topics: readonly (string | null)[],
  probe: RangeProbe,
): Promise<
  | { ok: true; value: CollectedLogs }
  | { ok: false; code: "RPC_ERROR" | "MALFORMED_LOGS"; reason: string }
> {
  const start = config.deploymentBlock;
  const settlement = config.settlement;
  if (start === null || settlement === null) {
    return { ok: false, code: "RPC_ERROR", reason: "discovery is not configured" };
  }

  const ids = new Set<string>();
  for (let from = start; from <= probe.latestBlock; from += probe.range) {
    const to = Math.min(from + probe.range - 1, probe.latestBlock);
    let logs: unknown;
    try {
      logs = await getLogs(request, {
        address: settlement,
        fromBlock: `0x${from.toString(16)}`,
        toBlock: `0x${to.toString(16)}`,
        topics: [...topics],
      });
    } catch (error) {
      return {
        ok: false,
        code: "RPC_ERROR",
        reason: error instanceof Error ? error.message : String(error),
      };
    }
    if (!Array.isArray(logs)) {
      return { ok: false, code: "MALFORMED_LOGS", reason: "eth_getLogs returned no array" };
    }
    for (const log of logs) {
      const loanId = loanIdOfLog(log);
      if (loanId === null) {
        return {
          ok: false,
          code: "MALFORMED_LOGS",
          reason: "a LoanProposed log carries no valid indexed loanId",
        };
      }
      ids.add(loanId);
    }
  }
  return { ok: true, value: { loanIds: [...ids] } };
}

/** A settlement address is only used when it looks like a 20-byte address. */
export function isAddress(value: string | null): value is `0x${string}` {
  return value !== null && HEX_ADDRESS.test(value);
}
