// Hosted-copy detection and the relay wording (Step 15, hosting readiness).
//
// The relay binds to 127.0.0.1 and is not deployed (ADR-0017), so a copy served
// from anywhere except localhost cannot reach it. That is a property of this
// build, not a network fault, and it must not be shown as one. This module is
// pure so it can be tested without a browser or a server.
//
// ASSUMPTION: "localhost" and "127.0.0.1" are the only hosts treated as local,
// because those are the only hosts the loopback relay can be reached from. An
// IPv6 loopback literal ("::1") and a LAN address are treated as hosted, which
// shows the honest message rather than a generic read failure.

export const HOSTED_RELAY_MESSAGE =
  "Private messaging is not available on this hosted copy. It runs on a local relay. See the video or run it locally.";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

/** True when the page is not served from loopback. An unknown host counts as hosted. */
export function isHostedCopy(hostname: string | undefined): boolean {
  return hostname === undefined || !isLoopbackHost(hostname);
}

/** The current hostname, or undefined when there is no location (for example in a worker). */
export function currentHostname(): string | undefined {
  return globalThis.location?.hostname;
}

/**
 * True when the relay could not be read and this page is not a local copy.
 * `relayNote` is the note `loadDeals` records when the inbox or outbox fails;
 * a null note means the relay answered, so there is nothing to explain.
 */
export function relayUnavailableOnHostedCopy(input: {
  readonly relayNote: string | null;
  readonly hostname?: string | undefined;
}): boolean {
  if (input.relayNote === null) return false;
  const hostname = input.hostname === undefined ? currentHostname() : input.hostname;
  return isHostedCopy(hostname);
}
