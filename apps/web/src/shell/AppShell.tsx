// One shell for every product route (ADR-0022 decision 1, restyled in Step 14b Addendum).
//
// A 240px sidebar with the wordmark, exactly two primary items (Home and Loans),
// a collapsed Advanced group at the bottom, and the wallet; a header with a mono
// breadcrumb, a serif page title, a status pill and the refresh control; a banner
// slot for notices. Setup, Diagnostics, Readiness and Privacy details render
// inside this shell, so exactly one navigation landmark and one h1 exist per route.

import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { Wordmark } from "../Wordmark.js";

export interface NavEntry {
  readonly key: string;
  readonly href: string;
  readonly label: string;
}

export const PRIMARY_NAV: readonly NavEntry[] = [
  { key: "overview", href: "#/overview", label: "Home" },
  { key: "loans", href: "#/loans", label: "Loans" },
];

export const ADVANCED_NAV: readonly NavEntry[] = [
  { key: "setup", href: "#/setup", label: "Setup" },
  { key: "diagnostics", href: "#/diagnostics", label: "Diagnostics" },
  { key: "readiness", href: "#/readiness", label: "Readiness" },
  { key: "privacy", href: "#/privacy", label: "Privacy details" },
];

export const NAV: readonly NavEntry[] = [...PRIMARY_NAV, ...ADVANCED_NAV];

export interface WalletBalance {
  readonly label: string;
  /** Formatted amount, or null when it could not be read. */
  readonly value: string | null;
  /** The exact token contract, for a title. */
  readonly address?: string;
}

export interface WalletView {
  readonly connected: boolean;
  readonly nativeAddress: string | null;
  readonly evmAddress: string | null;
  readonly chainLabel: string;
  /** null = not checked. */
  readonly chainOk: boolean | null;
  readonly identity: "match" | "account-mismatch" | "unreadable" | "unchecked";
  readonly seal: "unlocked" | "locked";
  readonly balances: readonly WalletBalance[];
}

export interface RefreshState {
  readonly onRefresh: () => void;
  readonly lastUpdated: string | null;
  readonly stale: boolean;
  readonly busy: boolean;
}

/** The four status pill states, with the label the header renders. */
export type ShellStatusKind = "live" | "offline" | "wrong-network" | "mismatch";

export type ShellStatus = {
  readonly kind: ShellStatusKind;
  readonly label: string;
};

interface AppShellProps {
  readonly active: string;
  readonly breadcrumb: string;
  readonly title: string;
  readonly children: ReactNode;
  readonly wallet: WalletView;
  readonly onConnect: () => void;
  readonly onDisconnect: () => void;
  readonly status: ShellStatus;
  readonly banners?: ReactNode;
  readonly refresh?: RefreshState | null;
  readonly attentionCount?: number | null;
}

const short = (value: string): string =>
  value.length <= 18 ? value : `${value.slice(0, 10)}...${value.slice(-6)}`;

function CopyButton({ value, label }: { readonly value: string; readonly label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="link copy-button"
      onClick={() => {
        if (typeof navigator === "undefined" || navigator.clipboard === undefined) return;
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1200);
        });
      }}
      aria-label={`Copy ${label}`}
    >
      {copied ? "copied" : "copy"}
    </button>
  );
}

function WalletBlock({
  wallet,
  onConnect,
  onDisconnect,
}: {
  readonly wallet: WalletView;
  readonly onConnect: () => void;
  readonly onDisconnect: () => void;
}) {
  if (!wallet.connected) {
    return (
      <section className="shell-wallet" aria-label="Wallet">
        <p className="shell-wallet-empty">Not connected.</p>
        <button type="button" className="button primary shell-connect" onClick={onConnect}>
          Connect QoreX wallet
        </button>
      </section>
    );
  }
  return (
    <section className="shell-wallet" aria-labelledby="wallet-heading">
      <h2 id="wallet-heading" className="shell-wallet-title">
        Wallet
      </h2>
      <div className="wallet-account">
        <code title={wallet.nativeAddress ?? ""}>{short(wallet.nativeAddress ?? "")}</code>
        {wallet.nativeAddress !== null && (
          <CopyButton value={wallet.nativeAddress} label="the wallet address" />
        )}
      </div>
      {wallet.evmAddress !== null && (
        <div className="wallet-evm muted">
          evm <code title={wallet.evmAddress}>{short(wallet.evmAddress)}</code>
          <CopyButton value={wallet.evmAddress} label="the EVM address" />
        </div>
      )}
      <div className="wallet-status-row">
        <span className={wallet.chainOk ? "badge good" : "badge bad"}>
          {wallet.chainOk ? `Diana (${wallet.chainLabel})` : "Wrong network"}
        </span>
      </div>
      <dl className="wallet-balances">
        {wallet.balances.map((balance) => (
          <div key={balance.label} className="wallet-balance">
            <dt>{balance.label}</dt>
            <dd title={balance.address ?? balance.label}>
              {balance.value === null ? "—" : balance.value}
            </dd>
          </div>
        ))}
      </dl>
      <button type="button" className="button shell-disconnect" onClick={onDisconnect}>
        Disconnect
      </button>
    </section>
  );
}

export function AppShell({
  active,
  breadcrumb,
  title,
  children,
  wallet,
  onConnect,
  onDisconnect,
  status,
  banners = null,
  refresh = null,
  attentionCount = null,
}: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();

  const isAdvancedActive = ADVANCED_NAV.some((item) => item.key === active);

  useEffect(() => {
    void active;
    setMenuOpen(false);
  }, [active]);

  useEffect(() => {
    const base = "LOANSHARK";
    document.title =
      attentionCount !== null && attentionCount > 0
        ? `${attentionCount} needs you - ${base}`
        : base;
    return () => {
      document.title = base;
    };
  }, [attentionCount]);

  return (
    <div className="app-shell product-shell" data-route={active}>
      <a className="skip-link" href="#main-content">
        skip to content
      </a>
      <div className="shell">
        <header className="shell-mobile-head">
          <button
            type="button"
            className="menu-button"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "Close menu" : "Menu"}
          </button>
          <span className="shell-mobile-brand">
            <Wordmark className="shell-wordmark" />
          </span>
        </header>

        <aside
          id={menuId}
          className={menuOpen ? "shell-sidebar open" : "shell-sidebar"}
          aria-label="Dashboard"
        >
          <div className="shell-brand">
            <Wordmark className="shell-wordmark" />
          </div>

          <nav className="shell-nav" aria-label="Sections">
            <div className="shell-primary-nav">
              {PRIMARY_NAV.map((entry) => (
                <a
                  key={entry.key}
                  href={entry.href}
                  className={entry.key === active ? "shell-nav-link active" : "shell-nav-link"}
                  aria-current={entry.key === active ? "page" : undefined}
                >
                  <span>{entry.label}</span>
                  {entry.key === "overview" && attentionCount !== null && attentionCount > 0 ? (
                    <span
                      className="nav-count"
                      role="status"
                      aria-label={`${attentionCount} need attention`}
                    >
                      {attentionCount}
                    </span>
                  ) : null}
                </a>
              ))}
            </div>

            <details className="shell-advanced" open={isAdvancedActive}>
              <summary className="shell-advanced-summary">Advanced</summary>
              <p className="shell-advanced-note">For developers and reviewers.</p>
              <div className="shell-advanced-links">
                {ADVANCED_NAV.map((entry) => (
                  <a
                    key={entry.key}
                    href={entry.href}
                    className={entry.key === active ? "shell-nav-link active" : "shell-nav-link"}
                    aria-current={entry.key === active ? "page" : undefined}
                  >
                    <span>{entry.label}</span>
                  </a>
                ))}
              </div>
            </details>
          </nav>

          <WalletBlock wallet={wallet} onConnect={onConnect} onDisconnect={onDisconnect} />
        </aside>

        <div className="shell-main">
          <header className="shell-head">
            <p className="shell-breadcrumb">{breadcrumb}</p>
            <div className="shell-head-row">
              <h1 className="shell-title">{title}</h1>
              <div className="shell-head-tools">
                <span className={`status-pill ${status.kind}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {status.label}
                </span>
                {refresh !== null && (
                  <div className="refresh-group">
                    <button
                      type="button"
                      className="button"
                      onClick={refresh.onRefresh}
                      disabled={refresh.busy}
                    >
                      {refresh.busy ? "Refreshing..." : "Refresh"}
                    </button>
                    {refresh.lastUpdated !== null && (
                      <span className={refresh.stale ? "refresh-time stale" : "refresh-time"}>
                        {refresh.stale
                          ? `Last updated ${refresh.lastUpdated}. Refreshing...`
                          : `updated ${refresh.lastUpdated}`}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
            {banners !== null && <div className="shell-banners">{banners}</div>}
          </header>
          <main id="main-content" tabIndex={-1} className="shell-content">
            {children}
          </main>
          <footer className="shell-footer">
            <p>
              Diana testnet only. The repository and the assistant deploy nothing and send no
              transaction. No recovery material is requested, read or stored.
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
