// The loan controller (ADR-0020).
//
// Every money action runs the same pipeline:
//   1. one transaction in flight per controller;
//   2. the ADR-0009 account identity guard; a mismatch or an unreadable comparison
//      blocks before any RPC that could lead to a send;
//   3. action-specific gates (C11 fund gate, both confirmations, exact amounts,
//      party consistency);
//   4. the existing read-only preflight; `blocked` or `unknown` means no send;
//   5. exactly one `eth_sendTransaction`;
//   6. a bounded receipt poll;
//   7. a fresh contract read that must show the expected state. A receipt alone
//      is never a success.
//
// A wallet rejection returns the wallet's exact error object, untouched, and is
// never retried. Nothing here signs, derives a key or reads key material.

import { checkPartiesMatchWallets, commitmentOf, type Terms } from "@loanshark/agreement";
import { ERC20_ABI, preflight, SETTLEMENT_ABI } from "@loanshark/preflight";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import {
  DEFAULT_RECEIPT_POLL,
  DEFAULT_RPC_TIMEOUT_MS,
  MAX_UINT256,
  POLL_STATES,
} from "./constants.js";
import { evaluateGuard } from "./guard.js";
import { readCall, readLoan, readState, readTerms } from "./read.js";
import type {
  ActionId,
  ActionResult,
  Address,
  ApproveInput,
  BlockReason,
  Bytes32,
  ConfirmationEvidence,
  ControllerDeps,
  FundInput,
  LoanControllerConfig,
  LoanRead,
  ProposeInput,
  TokenConfig,
  TxLifecycle,
  TxRecord,
} from "./types.js";

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const sameAddress = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** The first field where two term sets differ, with both values, or null. */
export function diffTerms(a: Terms, b: Terms): string | null {
  const fields: Array<keyof Terms> = [
    "borrower",
    "lender",
    "token",
    "principal",
    "interest",
    "dueDate",
    "graceSeconds",
    "fundingDeadline",
    "claimDeadline",
    "salt",
  ];
  for (const field of fields) {
    const left = a[field];
    const right = b[field];
    const equal =
      typeof left === "string" && typeof right === "string"
        ? sameAddress(left, right)
        : left === right;
    if (!equal) return field;
  }
  return null;
}

interface Plan {
  readonly action: ActionId;
  readonly token: Address;
  readonly amount: bigint;
  readonly loanId?: Bytes32;
  readonly terms?: Terms;
}

const idOf = (value: unknown): Bytes32 | null =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value) ? (value as Bytes32) : null;

/** Encodes the calldata for one action. The preflight encodes the same call. */
export function encodeAction(
  plan: Plan,
  settlement: Address,
): { to: Address; data: `0x${string}` } {
  if (plan.action === "approve") {
    return {
      to: plan.token,
      data: encodeFunctionData({
        abi: ERC20_ABI,
        functionName: "approve",
        args: [settlement, plan.amount],
      }),
    };
  }
  if (plan.action === "propose") {
    if (!plan.terms) throw new Error("propose requires terms");
    return {
      to: settlement,
      data: encodeFunctionData({
        abi: SETTLEMENT_ABI,
        functionName: "proposeLoan",
        args: [plan.terms],
      }),
    };
  }
  if (!plan.loanId) throw new Error(`${plan.action} requires a loanId`);
  if (plan.action === "repay") {
    return {
      to: settlement,
      data: encodeFunctionData({
        abi: SETTLEMENT_ABI,
        functionName: "repay",
        args: [plan.loanId, plan.amount],
      }),
    };
  }
  return {
    to: settlement,
    data: encodeFunctionData({
      abi: SETTLEMENT_ABI,
      functionName: plan.action,
      args: [plan.loanId],
    }),
  };
}

interface Receipt {
  readonly status: "0x1" | "0x0";
  readonly blockNumber: bigint | null;
}

interface ExpectedState {
  readonly describe: string;
  /** Reads the contract and says whether the expected state is present. */
  readonly check: () => Promise<{ ok: boolean; detail: string } | { failed: string }>;
}

export class LoanController {
  private readonly config: LoanControllerConfig;
  private readonly deps: ControllerDeps;
  private busy = false;
  private counter = 0;

  constructor(config: LoanControllerConfig, deps: ControllerDeps) {
    this.config = config;
    this.deps = deps;
  }

  /** Reads the loan, failing closed. Never guesses. */
  async readLoan(loanId: Bytes32): Promise<LoanRead> {
    return readLoan(this.config, this.deps.request, loanId);
  }

  async propose(input: ProposeInput): Promise<ActionResult> {
    const settlement = this.config.settlement;
    if (settlement === null) return this.notDeployed();
    const loanId = commitmentOf(input.terms, {
      chainId: BigInt(this.config.chainId),
      verifyingContract: settlement,
    });
    return this.execute(
      { action: "propose", token: input.terms.token, amount: 0n, terms: input.terms, loanId },
      async (account) => {
        const parties = this.checkParties(input.borrowerW, input.lenderW, input.terms);
        if (parties !== null) return parties;

        const evidence = await this.confirmations(loanId);
        if (evidence !== null) return { status: "blocked", reason: evidence };
        if (!sameAddress(account.evmAddress, input.terms.borrower)) {
          return {
            status: "blocked",
            reason: {
              code: "PREFLIGHT_BLOCKED",
              message: `Only the borrower may propose. The active account is ${account.evmAddress}, the terms name ${input.terms.borrower}.`,
            },
          };
        }
        return null;
      },
    );
  }

  async approveExact(input: ApproveInput): Promise<ActionResult> {
    if (input.amount === 0n) {
      return {
        status: "blocked",
        reason: { code: "AMOUNT_INVALID", message: "An approval of zero moves nothing. Refused." },
      };
    }
    if (input.amount === MAX_UINT256) {
      return {
        status: "blocked",
        reason: {
          code: "AMOUNT_INVALID",
          message: "An unlimited approval is refused. Approve the exact amount this action needs.",
        },
      };
    }
    const token = this.tokenFor(input.token);
    if (token === null) {
      return {
        status: "blocked",
        reason: {
          code: "AMOUNT_INVALID",
          field: "token",
          message: `The token ${input.token} is not one of the configured tokens.`,
        },
      };
    }
    return this.execute(
      { action: "approve", token: input.token, amount: input.amount },
      async () => null,
    );
  }

  async fund(input: FundInput): Promise<ActionResult> {
    const terms = input.terms;
    return this.execute(
      { action: "fund", token: terms.token, amount: terms.principal, loanId: input.loanId, terms },
      async (account) => {
        const settlement = this.config.settlement;
        if (settlement === null) return this.notDeployed();

        const parties = this.checkParties(input.borrowerW, input.lenderW, terms);
        if (parties !== null) return parties;

        // C11: the recomputed commitment must equal the loan id.
        const recomputed = commitmentOf(terms, {
          chainId: BigInt(this.config.chainId),
          verifyingContract: settlement,
        });
        if (!sameAddress(recomputed, input.loanId)) {
          return {
            status: "blocked",
            reason: {
              code: "COMMITMENT_MISMATCH",
              field: "loanId",
              message: `The commitment recomputed from the signed terms is ${recomputed}, but the loan id is ${input.loanId}. Nothing is sent.`,
            },
          };
        }

        // C11: the contract's own commitmentOf(terms) must equal the loan id.
        const onChain = await this.contractCommitment(terms);
        if (onChain === null) {
          return {
            status: "blocked",
            reason: {
              code: "TERMS_UNREADABLE",
              message: "commitmentOf(terms) could not be read from the contract. Nothing is sent.",
            },
          };
        }
        if (!sameAddress(onChain, input.loanId)) {
          return {
            status: "blocked",
            reason: {
              code: "COMMITMENT_MISMATCH",
              field: "loanId",
              message: `The contract computes ${onChain} for the signed terms, but the loan id is ${input.loanId}. Nothing is sent.`,
            },
          };
        }

        // C11: termsOf(loanId) must equal the signed terms field by field.
        const stored = await readTerms(this.deps.request, settlement, input.loanId);
        if (!stored.ok) {
          return {
            status: "blocked",
            reason: {
              code: "TERMS_UNREADABLE",
              message: `termsOf(${input.loanId}) could not be read: ${stored.reason} Nothing is sent.`,
            },
          };
        }
        const differing = diffTerms(stored.value, terms);
        if (differing !== null) {
          return {
            status: "blocked",
            reason: {
              code: "SIGNED_TERMS_MISMATCH",
              field: differing,
              message: `The signed terms and the contract terms differ at ${differing}. Nothing is sent.`,
            },
          };
        }

        if (!sameAddress(account.evmAddress, terms.lender)) {
          return {
            status: "blocked",
            reason: {
              code: "PREFLIGHT_BLOCKED",
              message: `Only the lender may fund. The active account is ${account.evmAddress}, the terms name ${terms.lender}.`,
            },
          };
        }
        return null;
      },
    );
  }

  async claim(loanId: Bytes32): Promise<ActionResult> {
    return this.loanAction("claim", loanId);
  }

  async repay(loanId: Bytes32, amount: bigint): Promise<ActionResult> {
    if (amount <= 0n) {
      return {
        status: "blocked",
        reason: { code: "AMOUNT_INVALID", message: "A repayment must be greater than zero." },
      };
    }
    const before = await this.repaidOf(loanId);
    if (before === null) {
      return {
        status: "blocked",
        reason: {
          code: "READ_UNKNOWN",
          message: "repaidOf could not be read, so the expected repayment state is unknown.",
        },
      };
    }
    const recorded = await this.configToken(loanId);
    if (recorded === null) {
      return {
        status: "blocked",
        reason: {
          code: "TERMS_UNREADABLE",
          message: "The loan's token could not be read from the contract. Nothing is sent.",
        },
      };
    }
    return this.execute({ action: "repay", token: recorded, amount, loanId }, async () => null, {
      describe: `repaidOf increases by ${amount}`,
      check: async () => {
        const after = await this.repaidOf(loanId);
        if (after === null) return { failed: "repaidOf could not be read after the receipt" };
        return after === before + amount
          ? { ok: true, detail: `repaid is ${after}` }
          : { failed: `repaid is ${after}, expected ${before + amount}` };
      },
    });
  }

  async withdraw(loanId: Bytes32): Promise<ActionResult> {
    return this.loanAction("withdraw", loanId, {
      describe: "withdrawableOf is zero",
      check: async () => {
        const settlement = this.config.settlement;
        if (settlement === null) return { failed: "no settlement contract is configured" };
        const raw = await readCall(
          this.deps.request,
          settlement,
          encodeFunctionData({
            abi: SETTLEMENT_ABI,
            functionName: "withdrawableOf",
            args: [loanId],
          }),
        );
        if (!raw.ok) return { failed: `withdrawableOf could not be read: ${raw.reason}` };
        try {
          const value = decodeFunctionResult({
            abi: SETTLEMENT_ABI,
            functionName: "withdrawableOf",
            data: raw.value,
          });
          return value === 0n
            ? { ok: true, detail: "nothing remains to withdraw" }
            : { failed: `withdrawable is ${value}, not zero` };
        } catch (error) {
          return { failed: `withdrawableOf could not be decoded: ${describeError(error)}` };
        }
      },
    });
  }

  async cancel(loanId: Bytes32): Promise<ActionResult> {
    return this.loanAction("cancel", loanId);
  }

  async expire(loanId: Bytes32): Promise<ActionResult> {
    return this.loanAction("expire", loanId);
  }

  async refund(loanId: Bytes32): Promise<ActionResult> {
    return this.loanAction("refund", loanId);
  }

  async markDefault(loanId: Bytes32): Promise<ActionResult> {
    return this.loanAction("markDefault", loanId);
  }

  // -------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------

  private notDeployed(): ActionResult {
    return {
      status: "blocked",
      reason: {
        code: "NOT_DEPLOYED",
        message: "No settlement contract is configured. Every money action is disabled.",
      },
    };
  }

  private tokenFor(address: Address): TokenConfig | null {
    return this.config.tokens.find((entry) => sameAddress(entry.address, address)) ?? null;
  }

  private async configToken(loanId: Bytes32): Promise<Address | null> {
    const settlement = this.config.settlement;
    if (settlement === null) return null;
    const terms = await readTerms(this.deps.request, settlement, loanId);
    return terms.ok ? terms.value.token : null;
  }

  private async contractCommitment(terms: Terms): Promise<Bytes32 | null> {
    const settlement = this.config.settlement;
    if (settlement === null) return null;
    const raw = await readCall(
      this.deps.request,
      settlement,
      encodeFunctionData({ abi: SETTLEMENT_ABI, functionName: "commitmentOf", args: [terms] }),
    );
    if (!raw.ok) return null;
    try {
      return idOf(
        decodeFunctionResult({
          abi: SETTLEMENT_ABI,
          functionName: "commitmentOf",
          data: raw.value,
        }),
      );
    } catch {
      return null;
    }
  }

  private async repaidOf(loanId: Bytes32): Promise<bigint | null> {
    const settlement = this.config.settlement;
    if (settlement === null) return null;
    const raw = await readCall(
      this.deps.request,
      settlement,
      encodeFunctionData({ abi: SETTLEMENT_ABI, functionName: "repaidOf", args: [loanId] }),
    );
    if (!raw.ok) return null;
    try {
      return decodeFunctionResult({
        abi: SETTLEMENT_ABI,
        functionName: "repaidOf",
        data: raw.value,
      });
    } catch {
      return null;
    }
  }

  private async allowanceOf(token: Address, owner: Address): Promise<bigint | null> {
    const settlement = this.config.settlement;
    if (settlement === null) return null;
    const raw = await readCall(
      this.deps.request,
      token,
      encodeFunctionData({
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [owner, settlement],
      }),
    );
    if (!raw.ok) return null;
    try {
      return decodeFunctionResult({ abi: ERC20_ABI, functionName: "allowance", data: raw.value });
    } catch {
      return null;
    }
  }

  private checkParties(borrowerW: string, lenderW: string, terms: Terms): ActionResult | null {
    const check = checkPartiesMatchWallets({ borrowerW, lenderW }, terms.borrower, terms.lender);
    if (check.pass) return null;
    return {
      status: "blocked",
      reason: {
        code: "PARTIES_MISMATCH",
        field: "parties_match_wallets",
        message: check.explanation,
      },
    };
  }

  /** Returns a block reason unless both confirmations verified for this loan id. */
  private async confirmations(loanId: Bytes32): Promise<BlockReason | null> {
    if (this.deps.verifyConfirmations === undefined) {
      return {
        code: "CONFIRMATIONS_MISSING",
        message:
          "No confirmation verifier is configured, so the two agreement confirmations cannot be proven. Nothing is sent.",
      };
    }
    let evidence: ConfirmationEvidence;
    try {
      evidence = await this.deps.verifyConfirmations(loanId);
    } catch (error) {
      return {
        code: "CONFIRMATIONS_MISSING",
        message: `The confirmation verifier failed: ${describeError(error)} Nothing is sent.`,
      };
    }
    if (evidence.loanId === null || !sameAddress(evidence.loanId, loanId)) {
      return {
        code: "CONFIRMATIONS_MISSING",
        message: `The confirmations are for ${evidence.loanId ?? "no loan"}, not ${loanId}. Nothing is sent.`,
      };
    }
    if (!evidence.borrower.verified || !evidence.lender.verified) {
      const parts: string[] = [];
      if (!evidence.borrower.verified) {
        parts.push(`borrower: ${evidence.borrower.reason ?? "not verified"}`);
      }
      if (!evidence.lender.verified) {
        parts.push(`lender: ${evidence.lender.reason ?? "not verified"}`);
      }
      return {
        code: "CONFIRMATIONS_MISSING",
        message: `Both confirmations must verify before propose. ${parts.join("; ")}`,
      };
    }
    return null;
  }

  private async loanAction(
    action: ActionId,
    loanId: Bytes32,
    expected?: ExpectedState,
  ): Promise<ActionResult> {
    const token = await this.configToken(loanId);
    if (token === null) {
      return {
        status: "blocked",
        reason: {
          code: this.config.settlement === null ? "NOT_DEPLOYED" : "TERMS_UNREADABLE",
          message:
            this.config.settlement === null
              ? "No settlement contract is configured. Every money action is disabled."
              : "The loan's token could not be read from the contract. Nothing is sent.",
        },
      };
    }
    return this.execute({ action, token, amount: 0n, loanId }, async () => null, expected);
  }

  /**
   * The single pipeline. `gate` runs after the guard and before the preflight;
   * it returns null to continue or a blocked result.
   */
  private async execute(
    plan: Plan,
    gate: (account: { evmAddress: Address; nativeAddress: string }) => Promise<ActionResult | null>,
    expected?: ExpectedState,
  ): Promise<ActionResult> {
    if (this.busy) {
      return {
        status: "blocked",
        reason: {
          code: "BUSY",
          message:
            "One transaction is already in flight. Wait for it to finish before sending another.",
        },
      };
    }
    this.busy = true;
    try {
      const settlement = this.config.settlement;
      if (settlement === null) return this.notDeployed();

      // 1. The account identity guard.
      const nativeAddress = await this.readNativeAccount();
      let evmAccounts: readonly string[] | null = null;
      try {
        const answer = await this.deps.request("eth_accounts", []);
        evmAccounts =
          Array.isArray(answer) && answer.every((item) => typeof item === "string")
            ? (answer as string[])
            : null;
      } catch {
        evmAccounts = null;
      }
      const guard = evaluateGuard({ nativeAddress, evmAccounts });
      if (guard.status === "account-mismatch") {
        return {
          status: "blocked",
          reason: { code: "ACCOUNT_MISMATCH", message: guard.message },
        };
      }
      if (guard.status === "unreadable") {
        return {
          status: "blocked",
          reason: { code: "WALLET_UNREADABLE", message: guard.message },
        };
      }

      // 2. Action-specific gates.
      const gated = await gate({
        evmAddress: guard.evmAddress,
        nativeAddress: guard.nativeAddress,
      });
      if (gated !== null) return gated;

      // 3. The read-only preflight. Blocked or unknown means no send.
      const publicFields: string[] = [];
      const planForPreflight = {
        action: plan.action,
        chainId: this.config.chainId,
        from: guard.evmAddress,
        settlement,
        token: plan.token,
        amount: plan.amount,
        ...(plan.loanId === undefined ? {} : { loanId: plan.loanId }),
        ...(plan.terms === undefined ? {} : { terms: plan.terms }),
      } as const;
      const pre = await preflight(
        planForPreflight,
        {
          expectedChainId: this.config.chainId,
          settlementAddress: settlement,
          allowedTokens: this.config.tokens.map((entry) => entry.address),
          ...(this.config.expectedRuntimeCodeHash === undefined
            ? {}
            : { expectedRuntimeCodeHash: this.config.expectedRuntimeCodeHash }),
        },
        {
          request: this.deps.request,
          timeoutMs: this.deps.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS,
        },
      );
      publicFields.push(...pre.publicFields);
      if (pre.status === "blocked") {
        return {
          status: "blocked",
          reason: {
            code: "PREFLIGHT_BLOCKED",
            message: "The preflight blocked this action. Nothing is sent.",
            checks: pre.checks,
          },
        };
      }
      if (pre.status === "unknown") {
        return {
          status: "blocked",
          reason: {
            code: "PREFLIGHT_UNKNOWN",
            message:
              "The preflight could not confirm this action, so it is not sent. An unknown check is never treated as ready.",
            checks: pre.checks,
          },
        };
      }

      // 4. One send, inside this call and nowhere else.
      const call = encodeAction(plan, settlement);
      let tx = this.record(plan.action, "AwaitingSignature", publicFields);
      let hash: Bytes32;
      try {
        const answer = await this.deps.request("eth_sendTransaction", [
          { from: guard.evmAddress, to: call.to, data: call.data, value: "0x0" },
        ]);
        const parsed = idOf(answer);
        if (parsed === null) {
          return {
            status: "unknown",
            tx: {
              ...tx,
              lifecycle: "Unknown",
              message: "eth_sendTransaction returned no 32-byte hash",
            },
            reason: `eth_sendTransaction returned ${JSON.stringify(answer)}, which is not a 32-byte hash.`,
          };
        }
        hash = parsed;
      } catch (error) {
        // The wallet's exact error, untouched. Never retried.
        return {
          status: "rejected",
          tx: {
            ...tx,
            lifecycle: "Rejected",
            error,
            message: `The wallet rejected the request: ${describeError(error)}. It was not retried.`,
          },
        };
      }
      tx = { ...tx, lifecycle: "Submitted", hash, message: `Sent ${hash}. Waiting for a receipt.` };

      // 5. Bounded receipt poll.
      const poll = this.deps.receiptPoll ?? DEFAULT_RECEIPT_POLL;
      const sleep =
        this.deps.sleep ??
        ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
      let receipt: Receipt | null = null;
      for (let attempt = 0; attempt < poll.attempts; attempt += 1) {
        if (attempt > 0) await sleep(poll.intervalMs);
        let raw: unknown;
        try {
          raw = await this.deps.request("eth_getTransactionReceipt", [hash]);
        } catch (error) {
          return {
            status: "unknown",
            tx: {
              ...tx,
              lifecycle: "Unknown",
              message: `The receipt read failed: ${describeError(error)}. The transaction may be mined; this is not a success.`,
            },
            reason: describeError(error),
          };
        }
        if (raw === null) continue;
        if (typeof raw !== "object") {
          return {
            status: "unknown",
            tx: {
              ...tx,
              lifecycle: "Unknown",
              message: "eth_getTransactionReceipt returned a non-object.",
            },
            reason: "eth_getTransactionReceipt returned a non-object",
          };
        }
        const record = raw as Record<string, unknown>;
        const status = record["status"];
        if (status !== "0x1" && status !== "0x0") {
          return {
            status: "unknown",
            tx: {
              ...tx,
              lifecycle: "Unknown",
              message: `The receipt carries no usable status (${JSON.stringify(status)}). This is not a success.`,
            },
            reason: "the receipt carries no usable status",
          };
        }
        const blockRaw = record["blockNumber"];
        receipt = {
          status,
          blockNumber:
            typeof blockRaw === "string" && /^0x[0-9a-fA-F]+$/.test(blockRaw)
              ? BigInt(blockRaw)
              : null,
        };
        break;
      }

      if (receipt === null) {
        return {
          status: "timeout",
          tx: {
            ...tx,
            lifecycle: "Timeout",
            message: `No receipt after ${poll.attempts} attempts. The transaction may still be mined; check the explorer before sending anything else. This does not unlock the next step.`,
          },
        };
      }

      const mined = {
        ...tx,
        receiptStatus: receipt.status,
        blockNumber: receipt.blockNumber,
      };

      if (receipt.status === "0x0") {
        return {
          status: "reverted",
          tx: {
            ...mined,
            lifecycle: "Reverted",
            message: "The receipt status is 0x0: the transaction reverted.",
          },
        };
      }

      // 6. A receipt is not a success. The chain must show the expected state.
      if (plan.action === "approve") {
        // An exact approval must be present in the token's own allowance, read
        // back from the chain. This is the only success signal for approve.
        const allowance = await this.allowanceOf(plan.token, guard.evmAddress);
        if (allowance === null) {
          return {
            status: "unknown",
            tx: {
              ...mined,
              lifecycle: "Unknown",
              message:
                "The approval was mined, but the allowance could not be read back. This is not a success.",
            },
            reason: "allowance could not be read after the receipt",
          };
        }
        if (allowance < plan.amount) {
          return {
            status: "unknown",
            tx: {
              ...mined,
              lifecycle: "Unknown",
              message: `The receipt is status 0x1 but allowance is ${allowance}, below the approved ${plan.amount}. This is not a success.`,
            },
            reason: `allowance ${allowance} is below ${plan.amount}`,
          };
        }
        return {
          status: "confirmed",
          tx: {
            ...mined,
            lifecycle: "Confirmed",
            message: `Confirmed ${hash} at block ${receipt.blockNumber ?? "unknown"}; allowance is ${allowance}.`,
          },
          loan: null,
          allowance,
        };
      }
      const confirmed = expected ?? (await this.defaultExpected(plan));
      if (confirmed === null) {
        return {
          status: "unknown",
          tx: {
            ...mined,
            lifecycle: "Unknown",
            message:
              "The transaction was mined, but no expected state could be defined for this action.",
          },
          reason: "no expected state for this action",
        };
      }
      const check = await confirmed.check();
      if ("failed" in check) {
        return {
          status: "unknown",
          tx: {
            ...mined,
            lifecycle: "Unknown",
            message: `The transaction was mined, but the confirming read failed: ${check.failed}. This is not a success.`,
          },
          reason: check.failed,
        };
      }
      if (!check.ok) {
        return {
          status: "unknown",
          tx: {
            ...mined,
            lifecycle: "Unknown",
            message: `The receipt is status 0x1 but the contract does not show ${confirmed.describe}: ${check.detail}. This is not a success.`,
          },
          reason: check.detail,
        };
      }

      const finalTx: TxRecord = {
        ...mined,
        lifecycle: "Confirmed",
        message: `Confirmed ${hash} at block ${receipt.blockNumber ?? "unknown"}; ${check.detail}.`,
      };
      const loan = await this.readLoan(plan.loanId as Bytes32);
      return { status: "confirmed", tx: finalTx, loan };
    } finally {
      this.busy = false;
    }
  }

  private async readNativeAccount(): Promise<string | null> {
    try {
      return await this.deps.nativeAccount();
    } catch {
      return null;
    }
  }

  private record(
    action: ActionId,
    lifecycle: TxLifecycle,
    publicFields: readonly string[],
  ): TxRecord {
    this.counter += 1;
    return {
      id: `tx-${this.counter}`,
      action,
      lifecycle,
      hash: null,
      receiptStatus: null,
      blockNumber: null,
      error: null,
      message: lifecycle === "AwaitingSignature" ? "Waiting for the wallet to approve." : "",
      publicFields,
    };
  }

  private async defaultExpected(plan: Plan): Promise<ExpectedState | null> {
    const settlement = this.config.settlement;
    const loanId = plan.loanId;
    if (settlement === null || loanId === undefined) return null;
    const stateTargets: Partial<Record<ActionId, number>> = {
      propose: 1,
      fund: 2,
      claim: 3,
      cancel: 6,
      expire: 7,
      refund: 8,
      markDefault: 4,
    };
    const target = stateTargets[plan.action];
    if (target === undefined) return null;
    return {
      describe: `the loan is ${POLL_STATES[target]}`,
      check: async () => {
        const state = await readState(this.deps.request, settlement, loanId);
        if (!state.ok) return { failed: state.reason };
        return state.value === target
          ? { ok: true, detail: `state is ${POLL_STATES[state.value]}` }
          : {
              failed: `state is ${POLL_STATES[state.value] ?? state.value}, expected ${POLL_STATES[target]}`,
            };
      },
    };
  }
}
