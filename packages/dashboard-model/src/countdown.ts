// Approximate countdowns.
//
// The chain clock is the latest block timestamp. The local clock drives the
// display tick. A countdown is therefore approximate and is labelled so in the
// UI. When the block timestamp is unreadable the countdown is Unknown, never a
// guess from the local clock alone (ADR-0022 decision 6).

import type { Countdown } from "./countdown-types.js";

export function countdown(deadline: bigint, chainNow: bigint | null, localNow: number): Countdown {
  if (chainNow === null) {
    return { status: "unknown", reason: "the latest block timestamp could not be read" };
  }
  const seconds = Number(deadline - chainNow);
  // A chain clock more than five minutes from the local clock makes the figure
  // visibly approximate; the flag says so instead of hiding the drift.
  const approximate = Math.abs(Number(chainNow) - localNow) > 300;
  if (seconds <= 0) return { status: "passed", seconds, text: "passed", approximate };
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const text =
    days > 0
      ? `about ${days}d ${hours}h`
      : hours > 0
        ? `about ${hours}h ${minutes}m`
        : `about ${minutes}m`;
  return { status: "future", seconds, text, approximate };
}
