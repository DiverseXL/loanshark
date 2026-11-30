// Dashboard data with an honest refresh (ADR-0022 decision 5).
//
// Every 10 seconds and on demand, discovery re-runs. A success updates the
// "last updated" time. A failure keeps the last good deals visibly marked
// stale; it is never shown as fresh. Nothing is persisted.

import { useCallback, useEffect, useRef, useState } from "react";
import { loadDeals, type LoadDealsResult, type RpcRequest } from "@loanshark/loan-discovery";
import type { RelaySource } from "@loanshark/loan-discovery";
import type { DeploymentConfig } from "../negotiation/deployment.js";

export interface DealsState {
  readonly data: LoadDealsResult | null;
  readonly loading: boolean;
  readonly lastUpdated: string | null;
  readonly stale: boolean;
  readonly refreshError: string | null;
  readonly refresh: () => void;
}

export interface UseDealsArgs {
  readonly enabled: boolean;
  readonly me: string | null;
  readonly walletW: string | null;
  readonly deployment: DeploymentConfig;
  readonly provider: { request(args: { method: string; params: unknown[] }): Promise<unknown> } | null;
  readonly relay: RelaySource | null;
  readonly intervalMs?: number;
}

const timeLabel = (date: Date): string =>
  date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function useDeals(args: UseDealsArgs): DealsState {
  const { enabled, me, walletW, deployment, provider, relay } = args;
  const intervalMs = args.intervalMs ?? 10_000;

  const [data, setData] = useState<LoadDealsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  // Keep the latest inputs in a ref so the timer does not restart on every
  // render while still reading current values.
  const inputs = useRef({ me, walletW, deployment, provider, relay, enabled });
  inputs.current = { me, walletW, deployment, provider, relay, enabled };
  const inFlight = useRef(false);

  const run = useCallback(async (): Promise<void> => {
    const current = inputs.current;
    if (!current.enabled || current.provider === null) return;
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const request: RpcRequest = (method, params) =>
        current.provider!.request({ method, params });
      const result = await loadDeals({
        me: current.me,
        walletW: current.walletW,
        config: {
          chainId: current.deployment.chainId,
          settlement: current.deployment.settlement,
          deploymentBlock: current.deployment.deploymentBlock,
          tokens: current.deployment.tokens,
        },
        deps: { request, relay: current.relay },
      });
      if (result.status === "ok") {
        setData(result);
        setLastUpdated(timeLabel(new Date()));
        setRefreshError(null);
      } else {
        // Keep the last good data; mark it stale with the reason.
        setRefreshError(result.reason ?? "the read failed");
      }
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : String(error));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Re-run whenever identity, deployment or provider changes.
    void enabled;
    void me;
    void walletW;
    void deployment.settlement;
    void deployment.deploymentBlock;
    void provider;
    void run();
  }, [run, enabled, me, walletW, deployment.settlement, deployment.deploymentBlock, provider]);

  useEffect(() => {
    const timer = window.setInterval(() => void run(), intervalMs);
    return () => window.clearInterval(timer);
  }, [run, intervalMs]);

  const refresh = useCallback(() => {
    void run();
  }, [run]);

  return {
    data,
    loading,
    lastUpdated,
    stale: refreshError !== null && data !== null,
    refreshError,
    refresh,
  };
}
