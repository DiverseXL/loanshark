// Read-only contract access for the loan controller.
//
// Every read returns a discriminated result. A failed or malformed read is
// `unknown` with the reason; it is never turned into a zero, a guess or a state.

import { POLL_STATES } from "./constants.js";
import type {
  Address,
  Bytes32,
  LoanControllerConfig,
  LoanRead,
  LoanStateView,
  PartyMoney,
  RpcRequest,
  Terms,
} from "./types.js";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { ERC20_ABI, SETTLEMENT_ABI } from "@loanshark/preflight";

export type ReadResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: string };

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const asHex = (value: unknown): `0x${string}` | null =>
  typeof value === "string" && /^0x[0-9a-fA-F]*$/.test(value) ? (value as `0x${string}`) : null;

/** One `eth_call` returning the raw hex, or a reason. Never throws. */
export async function readCall(
  request: RpcRequest,
  to: Address,
  data: `0x${string}`,
): Promise<ReadResult<`0x${string}`>> {
  try {
    const answer = await request("eth_call", [{ to, data }, "latest"]);
    const hex = asHex(answer);
    if (hex === null) return { ok: false, reason: "eth_call returned a malformed value" };
    return { ok: true, value: hex };
  } catch (error) {
    return { ok: false, reason: describeError(error) };
  }
}

/** `stateOf(loanId)` as a number, or a reason. */
export async function readState(
  request: RpcRequest,
  settlement: Address,
  loanId: Bytes32,
): Promise<ReadResult<number>> {
  const raw = await readCall(
    request,
    settlement,
    encodeFunctionData({ abi: SETTLEMENT_ABI, functionName: "stateOf", args: [loanId] }),
  );
  if (!raw.ok) return raw;
  try {
    const state = Number(
      decodeFunctionResult({ abi: SETTLEMENT_ABI, functionName: "stateOf", data: raw.value }),
    );
    if (!Number.isInteger(state) || state < 0 || state >= POLL_STATES.length) {
      return { ok: false, reason: `stateOf returned ${state}, which is not a known state` };
    }
    return { ok: true, value: state };
  } catch (error) {
    return { ok: false, reason: `stateOf could not be decoded: ${describeError(error)}` };
  }
}

export async function readTerms(
  request: RpcRequest,
  settlement: Address,
  loanId: Bytes32,
): Promise<ReadResult<Terms>> {
  const raw = await readCall(
    request,
    settlement,
    encodeFunctionData({ abi: SETTLEMENT_ABI, functionName: "termsOf", args: [loanId] }),
  );
  if (!raw.ok) return raw;
  try {
    return {
      ok: true,
      value: decodeFunctionResult({
        abi: SETTLEMENT_ABI,
        functionName: "termsOf",
        data: raw.value,
      }) as Terms,
    };
  } catch (error) {
    return { ok: false, reason: `termsOf could not be decoded: ${describeError(error)}` };
  }
}

async function readUint(
  request: RpcRequest,
  settlement: Address,
  functionName: "repaidOf" | "withdrawableOf" | "outstandingOf",
  loanId: Bytes32,
): Promise<ReadResult<bigint>> {
  const raw = await readCall(
    request,
    settlement,
    encodeFunctionData({ abi: SETTLEMENT_ABI, functionName, args: [loanId] }),
  );
  if (!raw.ok) return raw;
  try {
    return {
      ok: true,
      value: decodeFunctionResult({ abi: SETTLEMENT_ABI, functionName, data: raw.value }),
    };
  } catch (error) {
    return { ok: false, reason: `${functionName} could not be decoded: ${describeError(error)}` };
  }
}

async function readTokenUint(
  request: RpcRequest,
  token: Address,
  functionName: "balanceOf" | "allowance",
  args: readonly Address[],
): Promise<ReadResult<bigint>> {
  const data =
    functionName === "balanceOf"
      ? encodeFunctionData({ abi: ERC20_ABI, functionName, args: [args[0] as Address] })
      : encodeFunctionData({
          abi: ERC20_ABI,
          functionName,
          args: [args[0] as Address, args[1] as Address],
        });
  const raw = await readCall(request, token, data);
  if (!raw.ok) return raw;
  try {
    return {
      ok: true,
      value: decodeFunctionResult({ abi: ERC20_ABI, functionName, data: raw.value }),
    };
  } catch (error) {
    return { ok: false, reason: `${functionName} could not be decoded: ${describeError(error)}` };
  }
}

/** The latest block timestamp, or a reason. */
export async function readLatestBlockTime(request: RpcRequest): Promise<ReadResult<bigint>> {
  try {
    const block = await request("eth_getBlockByNumber", ["latest", false]);
    if (typeof block !== "object" || block === null) {
      return { ok: false, reason: "eth_getBlockByNumber returned no block object" };
    }
    const timestamp = (block as Record<string, unknown>)["timestamp"];
    const hex = asHex(timestamp);
    if (hex === null) return { ok: false, reason: "the latest block carries no timestamp" };
    return { ok: true, value: BigInt(hex) };
  } catch (error) {
    return { ok: false, reason: describeError(error) };
  }
}

/** Reads everything the loan view needs. Fails closed on any unreadable field. */
export async function readLoan(
  config: LoanControllerConfig,
  request: RpcRequest,
  loanId: Bytes32,
): Promise<LoanRead> {
  const settlement = config.settlement;
  if (settlement === null) {
    return { status: "not-deployed", reason: "The deployment config has no settlement address." };
  }

  const state = await readState(request, settlement, loanId);
  if (!state.ok) return { status: "unknown", reason: state.reason };

  const blockTime = await readLatestBlockTime(request);
  const latestBlockTime = blockTime.ok ? blockTime.value : null;
  const emptyMoney = null;

  if (state.value === 0) {
    return {
      status: "ok",
      loan: {
        loanId,
        state: POLL_STATES[0] as string,
        stateCode: 0,
        terms: null,
        token: null,
        principal: 0n,
        interest: 0n,
        totalDue: 0n,
        repaid: 0n,
        outstanding: 0n,
        withdrawable: 0n,
        borrower: emptyMoney,
        lender: emptyMoney,
        latestBlockTime,
      },
    };
  }

  const terms = await readTerms(request, settlement, loanId);
  if (!terms.ok) return { status: "unknown", reason: terms.reason };

  const repaid = await readUint(request, settlement, "repaidOf", loanId);
  if (!repaid.ok) return { status: "unknown", reason: repaid.reason };
  const withdrawable = await readUint(request, settlement, "withdrawableOf", loanId);
  if (!withdrawable.ok) return { status: "unknown", reason: withdrawable.reason };
  const outstanding = await readUint(request, settlement, "outstandingOf", loanId);
  if (!outstanding.ok) return { status: "unknown", reason: outstanding.reason };

  const token = config.tokens.find(
    (entry) => entry.address.toLowerCase() === terms.value.token.toLowerCase(),
  );

  const party = async (address: Address): Promise<ReadResult<PartyMoney>> => {
    const balance = await readTokenUint(request, terms.value.token, "balanceOf", [address]);
    if (!balance.ok) return balance;
    const allowance = await readTokenUint(request, terms.value.token, "allowance", [
      address,
      settlement,
    ]);
    if (!allowance.ok) return allowance;
    return { ok: true, value: { address, balance: balance.value, allowance: allowance.value } };
  };

  const borrower = await party(terms.value.borrower);
  if (!borrower.ok) return { status: "unknown", reason: borrower.reason };
  const lender = await party(terms.value.lender);
  if (!lender.ok) return { status: "unknown", reason: lender.reason };

  const view: LoanStateView = {
    loanId,
    state: POLL_STATES[state.value] as string,
    stateCode: state.value,
    terms: terms.value,
    token: token ?? null,
    principal: terms.value.principal,
    interest: terms.value.interest,
    totalDue: terms.value.principal + terms.value.interest,
    repaid: repaid.value,
    outstanding: outstanding.value,
    withdrawable: withdrawable.value,
    borrower: borrower.value,
    lender: lender.value,
    latestBlockTime,
  };
  return { status: "ok", loan: view };
}
