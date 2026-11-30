// Role derivation and money formatting.
//
// A wallet may be a `qor1` bech32 address or a 0x address. Both are reduced to
// the same 20 bytes before comparison, so the two forms of one account get the
// same role (ADR-0009, ADR-0022).

import { evmAddressOfBech32 } from "@loanshark/chain-client";
import type { Role, TokenInfo } from "./types.js";

const HEX_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/**
 * The 20-byte lowercase form of a wallet identifier, or null. A bech32 address
 * is decoded, never derived; a 0x address is lowercased.
 */
export function normalizedAddress(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.length === 0) return null;
  if (HEX_ADDRESS.test(value)) return value.toLowerCase();
  const decoded = evmAddressOfBech32(value);
  if (!decoded.ok) return null;
  return decoded.address.toLowerCase();
}

/**
 * Compares the connected wallet with the borrower and lender. The comparison is
 * on decoded bytes, so `qor1...` and its `0x...` form are the same account.
 */
export function deriveRole(
  me: string | null,
  terms: { readonly borrower: string; readonly lender: string } | null,
): Role {
  if (terms === null) return "neither";
  const mine = normalizedAddress(me);
  if (mine === null) return "neither";
  const borrower = normalizedAddress(terms.borrower);
  const lender = normalizedAddress(terms.lender);
  if (borrower !== null && mine === borrower) return "borrower";
  if (lender !== null && mine === lender) return "lender";
  return "neither";
}

/** Human units, exactly, from base units. Trailing zeros are trimmed. */
export function formatTokenAmount(amount: bigint, token: TokenInfo | null): string {
  const decimals = token?.decimals ?? 0;
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const scale = 10n ** BigInt(decimals);
  const whole = absolute / scale;
  const fraction = (absolute % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  const sign = negative ? "-" : "";
  const number = fraction === "" ? whole.toString() : `${whole}.${fraction}`;
  const label = token?.label ?? "units";
  return `${sign}${number} ${label}`;
}
