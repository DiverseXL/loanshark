// One shell for every product route (ADR-0022 decision 1, restyled in Step 14b).
//
// A 240px sidebar with the wordmark, six sections and the wallet at the bottom;
// a header with a mono breadcrumb, a serif page title, a status pill and the
// refresh control; a banner slot for the testnet notice and the account
// mismatch explanation. Setup, Diagnostics and Readiness render inside this
// shell, so exactly one navigation landmark and one h1 exist per route.

import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { Wordmark } from "../Wordmark.js";

export interface NavEntry {
  readonly key: string;
  readonly href: string;
  readonly label: string;
}

export const NAV: readonly NavEntry[] = [
  { key: "overview", href: "#/overview", label: "Overview" },
  { key: "loans", href: "#/loans", label: "Loans" },
  { key: "requests", href: "#/requests", label: "Requests" },
  { key: "setup", href: "#/setup", label: "Setup" },
  { key: "diagnostics", href: "#/diagnostics", label: "Diagnostics" },
  { key: "readiness", href: "#/readiness", label: "Readiness" },
];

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

function CopyButton({
  value,
  label,
}: {
  readonly value: string;
  readonly label: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="link copy-button"
      onClick={() => {
        if (
          typeof navigator === "undefined" ||
          navigator.clipboard === undefined
        )
          return;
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

function GuardChip({
  ok,
  title,
  children,
}: {
  readonly ok: boolean | null;
  readonly title: string;
  readonly children: ReactNode;
}) {
  const className =
    ok === true ? "chip good" : ok === false ? "chip bad" : "chip";
  return (
    <span className={className} title={title}>
      {children}
    </span>
  );
}

const CHAIN_TITLE =
  "QoreX must be on QoreChain Diana. Both the native lane and EVM chain 9800 are checked.";
const IDENTITY_TITLE =
  "The native qor1 account you have selected must be the same account as the Ethereum account QoreX uses for transactions. A coin-118 native account has no EVM address, so it cannot sign or send here.";
const SEAL_TITLE =
  "The seal account is the local key that opens private requests and offers. It is created and unlocked in Setup and never leaves your device.";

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
        <button
          type="button"
          className="button primary shell-connect"
          onClick={onConnect}
        >
          Connect Wallet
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
        <code title={wallet.nativeAddress ?? ""}>
          {short(wallet.nativeAddress ?? "")}
        </code>
        {wallet.nativeAddress !== null && (
          <CopyButton value={wallet.nativeAddress} label="the wallet address" />
        )}
      </div>
      {wallet.evmAddress !== null && (
        <div className="wallet-evm muted">
          evm <code title={wallet.evmAddress}>{short(wallet.evmAddress)}</code>
        </div>
      )}
      <div className="wallet-chips">
        <GuardChip ok={wallet.chainOk} title={CHAIN_TITLE}>
          chain {wallet.chainOk === false ? "not ready" : wallet.chainLabel}
        </GuardChip>
        <GuardChip
          ok={
            wallet.identity === "match"
              ? true
              : wallet.identity === "unchecked"
                ? null
                : false
          }
          title={IDENTITY_TITLE}
        >
          identity{" "}
          {wallet.identity === "match"
            ? "match"
            : wallet.identity.replace("-", " ")}
        </GuardChip>
        <GuardChip
          ok={wallet.seal === "unlocked" ? true : null}
          title={SEAL_TITLE}
        >
          seal {wallet.seal}
        </GuardChip>
      </div>
      <dl className="wallet-balances">
        {wallet.balances.map((balance) => (
          <div key={balance.label} className="wallet-balance">
            <dt>{balance.label}</dt>
            <dd title={balance.address ?? balance.label}>
              {balance.value === null ? (
                <span className="unknown-inline">Unknown</span>
              ) : (
                balance.value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        className="button shell-disconnect"
        onClick={onDisconnect}
      >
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
            <span className="testnet-pill">TESTNET</span>
          </span>
        </header>

        <aside
          id={menuId}
          className={menuOpen ? "shell-sidebar open" : "shell-sidebar"}
          aria-label="Dashboard"
        >
          <div className="shell-brand">
            <Wordmark className="shell-wordmark" />
            <span className="testnet-pill">TESTNET</span>
          </div>
          <nav className="shell-nav" aria-label="Sections">
            {NAV.map((entry) => (
              <a
                key={entry.key}
                href={entry.href}
                className={
                  entry.key === active
                    ? "shell-nav-link active"
                    : "shell-nav-link"
                }
                aria-current={entry.key === active ? "page" : undefined}
              >
                <span>{entry.label}</span>
                {entry.key === "overview" &&
                attentionCount !== null &&
                attentionCount > 0 ? (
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
          </nav>
          <WalletBlock
            wallet={wallet}
            onConnect={onConnect}
            onDisconnect={onDisconnect}
          />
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
                      {refresh.busy ? "Reading the chain..." : "Refresh"}
                    </button>
                    <span
                      className={
                        refresh.stale ? "refresh-time stale" : "refresh-time"
                      }
                    >
                      {refresh.lastUpdated === null
                        ? "not read yet"
                        : `${refresh.stale ? "stale since" : "updated"} ${refresh.lastUpdated}`}
                    </span>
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
              Diana testnet only. The repository and the assistant deploy
              nothing and send no transaction. No recovery material is
              requested, read or stored.
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
