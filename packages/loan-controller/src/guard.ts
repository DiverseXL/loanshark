// The account identity guard, applied by every money action (ADR-0009).
//
// QoreX reports one EVM account over `eth_accounts` whatever native account is
// active. The wallet account W is the native account whose bech32 payload carries
// the same 20 bytes. The guard decodes that payload and compares the bytes; it
// never derives an address from a public key.

import { evmAddressOfBech32 } from "@loanshark/chain-client";
import type { Address } from "./types.js";

export type GuardResult =
  | { readonly status: "match"; readonly evmAddress: Address; readonly nativeAddress: string }
  | {
      readonly status: "account-mismatch";
      readonly evmAddress: string;
      readonly nativeAddress: string;
      readonly message: string;
    }
  | { readonly status: "unreadable"; readonly message: string };

export interface GuardInput {
  readonly nativeAddress: string | null;
  readonly evmAccounts: readonly string[] | null;
}

/** Pure comparison of the two readings. Never throws. */
export function evaluateGuard(input: GuardInput): GuardResult {
  if (input.evmAccounts === null || input.evmAccounts.length === 0) {
    return {
      status: "unreadable",
      message:
        "The wallet reported no EVM account, so the active native account cannot be compared with the EVM lane. Nothing is sent.",
    };
  }
  const evmAddress = input.evmAccounts[0] as string;
  if (input.nativeAddress === null) {
    return {
      status: "unreadable",
      message:
        "No native account was read, so it cannot be compared with the EVM account. Nothing is sent.",
    };
  }
  const decoded = evmAddressOfBech32(input.nativeAddress);
  if (!decoded.ok) {
    return {
      status: "unreadable",
      message: `The native account ${input.nativeAddress} could not be decoded: ${decoded.message} Nothing is sent.`,
    };
  }
  if (decoded.address.toLowerCase() !== evmAddress.toLowerCase()) {
    return {
      status: "account-mismatch",
      evmAddress,
      nativeAddress: input.nativeAddress,
      message:
        `ACCOUNT_MISMATCH: QoreX reports one EVM account (${evmAddress}) regardless of which account is active, ` +
        `and the active native account ${input.nativeAddress} carries ${decoded.address}. ` +
        "Switch QoreX to the Ethereum (coin 60) account before signing or sending.",
    };
  }
  return {
    status: "match",
    evmAddress: decoded.address.toLowerCase() as Address,
    nativeAddress: input.nativeAddress,
  };
}
