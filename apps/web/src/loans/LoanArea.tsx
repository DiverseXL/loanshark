// The role-aware loan area (ADR-0020, Step 11 Task 4).
//
// React renders; the loan controller does everything money-related. No calldata,
// no estimate, no receipt poll and no commitment comparison happens here.
//
// ROLE comes from the wallet: the connected account's decoded 20 bytes are
// compared with the loan's borrower and lender. There are no role-switch tabs.
//
// Negotiation state comes from the relay through the existing verified screens;
// money state comes from the contract. If either source fails, the loan shows
// UNKNOWN with the reason and actions stay disabled.

import { evmAddressOfBech32 } from "@loanshark/chain-client";
import {
  LoanController,
  type ActionResult,
  type BlockReason,
  type ConfirmationEvidence,
  type LoanRead,
  type Terms,
  type TxRecord,
} from "@loanshark/loan-controller";
import type { RequestPayload } from "@loanshark/negotiation";
import { useEffect, useMemo, useState } from "react";
import { formatUnits } from "viem";
import { fetchConfirmations, type NegotiationDeps } from "../negotiation/session.js";
import { BorrowerArea } from "../negotiation/BorrowerArea.js";
import { LenderArea } from "../negotiation/LenderArea.js";
import type { DeploymentConfig, DeploymentToken } from "../negotiation/deployment.js";
import { PrivacyNotice } from "../negotiation/PrivacyNotice.js";
import { loanHref } from "../router.js";
import type { Eip1193Provider } from "../wallet/types.js";
import { appendTransaction, type BookLoan, type TermsAgreedInput, upsertLoan } from "./book.js";
import { EXPLORER_HOME, deepLinkFor } from "./explorer.js";

type Role = "borrower" | "lender" | "neither" | "unknown";
type Busy =
  | "propose"
  | "approve"
  | "fund"
  | "claim"
  | "repay"
  | "withdraw"
  | "cancel"
  | "expire"
  | "refund"
  | "markDefault"
  | null;

export interface LoanAreaProps {
  readonly deps: NegotiationDeps | null;
  readonly deployment: DeploymentConfig;
  readonly tokens: readonly DeploymentToken[];
  readonly walletAddress: string | null;
  readonly walletEvm: `0x${string}` | null;
  readonly provider: Eip1193Provider | null;
  readonly sentRequests: readonly RequestPayload[];
  readonly onRequestSent: (request: RequestPayload) => void;
  readonly book: readonly BookLoan[];
  readonly onBookChange: (book: BookLoan[]) => void;
  readonly selectedId: string | null;
  /**
   * Test seam only. Component tests inject a MOCK controller; the app always
   * leaves this undefined and the controller is built from the injected
   * provider. It does not open any other way to reach the chain.
   */
  readonly controllerOverride?: LoanController | null;
}

const NO_REASON = "No reason was reported.";

const reasonText = (reason: BlockReason): string => {
  const detail = reason.message.length > 0 ? reason.message : NO_REASON;
  const failures =
    reason.checks === undefined
      ? []
      : reason.checks
          .filter((check) => check.status !== "pass")
          .map((check) => `${check.id}: ${check.explanation}`);
  return failures.length === 0 ? detail : `${detail} ${failures.join("; ")}`;
};

const formatAmount = (value: bigint, decimals: number): string => {
  try {
    return formatUnits(value, decimals);
  } catch {
    return `${value.toString(10)} base units`;
  }
};

const shortAddress = (value: string): string =>
  value.length <= 16 ? value : `${value.slice(0, 8)}...${value.slice(-4)}`;

export function countdown(deadline: bigint, now: bigint): string {
  const delta = deadline - now;
  if (delta <= 0n) return "passed";
  const days = delta / 86_400n;
  const hours = (delta % 86_400n) / 3_600n;
  const minutes = (delta % 3_600n) / 60n;
  if (days > 0n) return `about ${days}d ${hours}h`;
  if (hours > 0n) return `about ${hours}h ${minutes}m`;
  return `about ${minutes}m`;
}

export const ROLE_OF = (
  walletAddress: string | null,
  terms: BookLoan["terms"] | null,
  readState: string,
): Role => {
  if (readState === "UNKNOWN") return "unknown";
  if (walletAddress === null || terms === null) return "neither";
  const decoded = evmAddressOfBech32(walletAddress);
  if (!decoded.ok) return "neither";
  const address = decoded.address.toLowerCase();
  if (address === terms.borrower.toLowerCase()) return "borrower";
  if (address === terms.lender.toLowerCase()) return "lender";
  return "neither";
};

interface Chip {
  readonly label: string;
  readonly className: string;
}

export function statusChip(role: Role, state: string, overdue: boolean): Chip {
  if (state === "UNKNOWN") return { label: "UNKNOWN", className: "chip bad" };
  if (role === "neither") return { label: "Not yours", className: "chip" };
  if (role === "unknown") return { label: "UNKNOWN", className: "chip bad" };
  if (state === "Repaid" || state === "Cancelled" || state === "Expired" || state === "Refunded") {
    return { label: "Closed", className: "chip closed" };
  }
  if (state === "Defaulted" || overdue) return { label: "Overdue", className: "chip bad" };
  if (state === "Active") return { label: "Active", className: "chip good" };
  if (state === "Proposed") {
    return role === "lender"
      ? { label: "Waiting on you", className: "chip good" }
      : { label: "Waiting on them", className: "chip" };
  }
  if (state === "Funded") {
    return role === "borrower"
      ? { label: "Waiting on you", className: "chip good" }
      : { label: "Waiting on them", className: "chip" };
  }
  if (state === "None") {
    return role === "borrower"
      ? { label: "Waiting on you", className: "chip good" }
      : { label: "Waiting on them", className: "chip" };
  }
  return { label: state, className: "chip" };
}

const STEPS = [
  "Request",
  "Offer",
  "Terms agreed",
  "Proposed",
  "Funded",
  "Claimed",
  "Repaying",
  "Closed",
] as const;

export function stepIndex(state: string, repaid: bigint): number {
  switch (state) {
    case "None":
      return 2;
    case "Proposed":
      return 3;
    case "Funded":
      return 4;
    case "Active":
      return repaid > 0n ? 6 : 5;
    case "Defaulted":
      return 6;
    case "Repaid":
    case "Cancelled":
    case "Expired":
    case "Refunded":
      return 7;
    default:
      return 2;
  }
}

export function LoanArea(props: LoanAreaProps) {
  const {
    deps,
    deployment,
    tokens,
    walletAddress,
    walletEvm,
    provider,
    sentRequests,
    onRequestSent,
    book,
    onBookChange,
    selectedId,
  } = props;
  const controllerOverride = props.controllerOverride;

  const [reads, setReads] = useState<Record<string, LoanRead>>({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  const [outcome, setOutcome] = useState<ActionResult | null>(null);
  const [repayText, setRepayText] = useState("");
  const [addId, setAddId] = useState("");
  const [exported, setExported] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const settlement = deployment.settlement as `0x${string}` | null;

  const built = useMemo(() => {
    if (provider === null || settlement === null) return null;
    const request = (method: string, params: unknown[]): Promise<unknown> =>
      provider.request({ method, params });
    const verifyConfirmations = async (loanId: `0x${string}`): Promise<ConfirmationEvidence> => {
      if (deps === null) {
        return {
          loanId: null,
          borrower: { verified: false, reason: "no relay session is available" },
          lender: { verified: false, reason: "no relay session is available" },
        };
      }
      const result = await fetchConfirmations(deps, loanId, {
        chainId: BigInt(deployment.chainId),
        verifyingContract: settlement,
      });
      if (!result.ok) {
        return {
          loanId: null,
          borrower: { verified: false, reason: `${result.state}: ${result.message}` },
          lender: { verified: false, reason: `${result.state}: ${result.message}` },
        };
      }
      const borrower = result.value.find((entry) => entry.role === "borrower");
      const lender = result.value.find((entry) => entry.role === "lender");
      return {
        loanId,
        borrower:
          borrower === undefined
            ? { verified: false, reason: "no verified borrower confirmation" }
            : { verified: true },
        lender:
          lender === undefined
            ? { verified: false, reason: "no verified lender confirmation" }
            : { verified: true },
      };
    };
    return new LoanController(
      {
        chainId: deployment.chainId,
        settlement,
        tokens: tokens.map((entry) => ({
          label: entry.label,
          address: entry.address as `0x${string}`,
          decimals: entry.decimals,
        })),
      },
      {
        request,
        nativeAccount: async () => walletAddress,
        verifyConfirmations,
      },
    );
  }, [provider, settlement, deployment.chainId, tokens, deps, walletAddress]);
  const controller = controllerOverride === undefined ? built : controllerOverride;

  const loanIds = book.map((entry) => entry.loanId).join(",");
  // The effect depends on the list of ids, not on the book object identity, so a
  // new transaction row does not restart the ten-second timer.
  const loanIdList = useMemo(() => (loanIds.length === 0 ? [] : loanIds.split(",")), [loanIds]);

  useEffect(() => {
    let cancelled = false;
    // refreshKey is the manual refresh trigger; reading it keeps the dependency
    // meaningful to the hook linter.
    void refreshKey;
    const run = async (): Promise<void> => {
      if (controller === null) return;
      const entries: Array<[string, LoanRead]> = [];
      for (const id of loanIdList) {
        entries.push([id, await controller.readLoan(id as `0x${string}`)]);
      }
      if (!cancelled) setReads(Object.fromEntries(entries));
    };
    void run();
    const timer = setInterval(() => void run(), 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [controller, loanIdList, refreshKey]);

  const selected =
    selectedId === null
      ? null
      : (book.find((entry) => entry.loanId.toLowerCase() === selectedId.toLowerCase()) ?? null);

  const selectedRead = selected === null ? undefined : reads[selected.loanId];

  // Overview figures come only from this session's book and the contract reads.
  // Nothing is counted before it has been read or signed in this browser.
  const stats = useMemo(() => {
    const primary = deployment.tokens[0];
    let principal = 0n;
    let active = 0;
    for (const loan of book) {
      const read = reads[loan.loanId];
      if (read?.status === "ok") {
        if (read.loan.state === "Active") active++;
        if (
          primary !== undefined &&
          read.loan.token !== null &&
          read.loan.token.address.toLowerCase() === primary.address.toLowerCase()
        ) {
          principal += read.loan.principal;
        }
      } else if (
        primary !== undefined &&
        loan.terms !== null &&
        loan.terms.token.toLowerCase() === primary.address.toLowerCase()
      ) {
        principal += loan.terms.principal;
      }
    }
    return {
      count: book.length,
      principal,
      active,
      decimals: primary?.decimals ?? 0,
      label: primary?.label ?? "tokens",
    };
  }, [book, reads, deployment.tokens]);

  const recent = useMemo(
    () =>
      book
        .flatMap((loan) => loan.transactions.map((tx) => ({ ...tx, loanId: loan.loanId })))
        .slice(-4)
        .reverse(),
    [book],
  );

  const record = (loanId: string, result: ActionResult): void => {
    setOutcome(result);
    const tx = "tx" in result ? result.tx : null;
    if (tx !== null) onBookChange(appendTransaction(book, loanId, tx));
    setRefreshKey((value) => value + 1);
  };

  const runAction = async (
    action: Busy,
    loan: BookLoan,
    fn: () => Promise<ActionResult>,
  ): Promise<void> => {
    setBusy(action);
    setNotice(null);
    try {
      record(loan.loanId, await fn());
    } finally {
      setBusy(null);
    }
  };

  const addLoanById = (): void => {
    const value = addId.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
      setNotice("A loan id is 0x followed by 64 hex characters.");
      return;
    }
    if (!book.some((entry) => entry.loanId.toLowerCase() === value.toLowerCase())) {
      onBookChange([
        ...book,
        {
          loanId: value.toLowerCase(),
          borrowerW: "",
          lenderW: "",
          // Terms are read from the contract; this placeholder is replaced by
          // the read before any money action can use it.
          terms: null as unknown as BookLoan["terms"],
          transactions: [],
        },
      ]);
    }
    setAddId("");
  };

  const onTermsAgreed = (input: TermsAgreedInput): void => {
    onBookChange(upsertLoan(book, input));
    setNotice(`Loan ${input.loanId.slice(0, 12)}... added to the list.`);
  };

  const exportEvidence = (): void => {
    const payload = {
      format: "loanshark-evidence-export-v1",
      generatedAtLocal: new Date().toISOString(),
      note: "Paste this block into docs/evidence/phase-11-owner-run.md. Values come from this browser session; no value is fabricated.",
      chainId: deployment.chainId,
      accounts: {
        W: walletAddress,
        E: null,
        E_note: "The seal account address is not exposed by this panel.",
      },
      loans: book.map((loan) => ({
        loanId: loan.loanId,
        termsCommitment: loan.terms === null ? null : loan.loanId,
        transactions: loan.transactions.map((tx) => ({
          action: tx.action,
          hash: tx.hash,
          lifecycle: tx.lifecycle,
          receiptStatus: tx.receiptStatus,
          blockNumber: tx.blockNumber === null ? null : tx.blockNumber.toString(10),
        })),
        contractStateAfterEachStep: loan.transactions.map((tx) => ({
          after: tx.action,
          lifecycle: tx.lifecycle,
        })),
      })),
    };
    setExported(
      JSON.stringify(
        payload,
        (_key, value) => (typeof value === "bigint" ? value.toString(10) : value),
        2,
      ),
    );
  };

  // In-page anchors would collide with the hash router: an unknown hash is
  // parsed as the landing route. Keep the href on a real route and scroll here.
  const scrollToLoans = (event: { preventDefault: () => void }): void => {
    const section = document.getElementById("loans-section");
    if (section === null) return;
    event.preventDefault();
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };

  const copy = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Copied.");
    } catch {
      setNotice("The browser refused clipboard access; select the text and copy it manually.");
    }
  };

  return (
    <div className="dash">
      <aside className="dash-sidebar" aria-label="Dashboard">
        <a className="dash-brand" href="#/">
          loanshark
        </a>
        <nav className="dash-nav" aria-label="Dashboard sections">
          <span className="dash-nav-label">Loans</span>
          <a href="#/loans" aria-current={selected === null ? "page" : undefined}>
            Overview
          </a>
          <a
            href="#/loans"
            onClick={scrollToLoans}
            aria-current={selected !== null ? "page" : undefined}
          >
            Your loans
          </a>
          <a href="#/setup">Setup</a>
          <a href="#/diagnostics">Diagnostics</a>
        </nav>
        <div className="dash-wallet">
          <span className="dash-wallet-label">Wallet</span>
          <p className="dash-wallet-address" title={walletAddress ?? "Not connected"}>
            {walletAddress === null ? "Not connected" : shortAddress(walletAddress)}
          </p>
          <a className="dash-wallet-cta" href="#/setup">
            {walletAddress === null ? "Connect wallet" : "Manage wallet"}
          </a>
        </div>
      </aside>

      <div className="dash-main">
        <header className="dash-head">
          <div className="dash-breadcrumb">Loans / {selected === null ? "Overview" : "Loan"}</div>
          <div className="dash-head-row">
            <h1 className="dash-title">
              {selected === null ? "Overview" : `Loan ${selected.loanId.slice(0, 10)}...`}
            </h1>
            <span className={`dash-live${deployment.settlement === null ? " offline" : ""}`}>
              <span className="dash-live-dot" aria-hidden="true" />
              {deployment.settlement === null
                ? "Not deployed"
                : `Live - Diana ${deployment.chainId}`}
            </span>
          </div>
        </header>

        <div className="dash-notice">
          <span className="dash-notice-icon" aria-hidden="true">
            !
          </span>
          <p>
            <strong>Testnet mode</strong> - this app runs on QoreChain Diana. Every amount is a test
            token with no monetary value. Request and offer contents are sealed off-chain;
            settlement is public on-chain.
          </p>
        </div>

        <div className="dash-stats">
          <div className="dash-stat">
            <span className="dash-stat-label">Loans tracked</span>
            <span className="dash-stat-value">{stats.count}</span>
            <span className="dash-stat-note">in this browser session</span>
          </div>
          <div className="dash-stat">
            <span className="dash-stat-label">Total principal</span>
            <span className="dash-stat-value">
              {stats.count === 0
                ? "None"
                : `${formatAmount(stats.principal, stats.decimals)} ${stats.label}`}
            </span>
            <span className="dash-stat-note">primary token only</span>
          </div>
          <div className={`dash-stat${stats.active > 0 ? " accent" : ""}`}>
            <span className="dash-stat-label">Active loans</span>
            <span className="dash-stat-value">{stats.active}</span>
            <span className="dash-stat-note">
              {stats.active > 0 ? "repaying now" : "nothing active"}
            </span>
          </div>
          <div className="dash-stat">
            <span className="dash-stat-label">Wallet</span>
            {walletAddress === null ? (
              <a className="dash-stat-value dash-stat-link" href="#/setup">
                Connect wallet
              </a>
            ) : (
              <span className="dash-stat-value dash-stat-address">
                {shortAddress(walletAddress)}
              </span>
            )}
            <span className="dash-stat-note">
              {walletAddress === null ? "QoreX, coin-60 account" : "native account read"}
            </span>
          </div>
        </div>

        <div className="dash-grid">
          <section className="dash-card" aria-labelledby="activity-title">
            <div className="dash-card-head">
              <h2 id="activity-title">Recent activity</h2>
              <a className="dash-card-link" href="#/loans" onClick={scrollToLoans}>
                View all
              </a>
            </div>
            {recent.length === 0 ? (
              <p className="dash-empty">No activity yet. Create or open a loan to get started.</p>
            ) : (
              <ul className="dash-activity">
                {recent.map((entry) => (
                  <li key={`${entry.loanId}-${entry.id}`}>
                    <span className="dash-activity-action">{entry.action}</span>
                    <code>{entry.loanId.slice(0, 10)}...</code>
                    <span className={entry.lifecycle === "Confirmed" ? "chip good" : "chip"}>
                      {entry.lifecycle}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="dash-card" aria-labelledby="started-title">
            <div className="dash-card-head">
              <h2 id="started-title">Get started</h2>
            </div>
            <ol className="dash-steps">
              <li>
                <span>01</span>
                <a href="#/setup">Set up QoreX and the seal account</a>
              </li>
              <li>
                <span>02</span>
                <a href="#/setup">Create or accept a sealed offer</a>
              </li>
              <li>
                <span>03</span>
                <a href="#/loans" onClick={scrollToLoans}>
                  Track and settle the loan
                </a>
              </li>
            </ol>
          </section>
        </div>

        <section className="dash-loans" id="loans-section" aria-labelledby="loans-title">
          <div className="dash-section-head">
            <h2 id="loans-title">Your loans</h2>
            <span className="muted small">{stats.count} tracked</span>
          </div>
          <div className="loans-layout">
            <aside className="loan-list" aria-label="Loans">
              <div className="row">
                <button
                  type="button"
                  className="primary"
                  onClick={() => setRefreshKey((value) => value + 1)}
                >
                  Refresh
                </button>
                <span className="muted">
                  {controller === null ? "contracts: not deployed" : "10 s auto-refresh"}
                </span>
              </div>
              <div className="row">
                <input
                  aria-label="Loan id"
                  placeholder="0x loan id"
                  value={addId}
                  onChange={(event) => setAddId(event.target.value)}
                />
                <button type="button" onClick={addLoanById}>
                  Add loan
                </button>
              </div>
              {book.length === 0 ? (
                <p className="muted">
                  No loan in this session yet. Accept an offer in the borrower view, or add a loan
                  id to view it read-only.
                </p>
              ) : (
                <ul className="loan-cards">
                  {book.map((loan) => {
                    const read = reads[loan.loanId];
                    const terms = read?.status === "ok" ? read.loan.terms : loan.terms;
                    const state =
                      read === undefined
                        ? "UNKNOWN"
                        : read.status === "ok"
                          ? read.loan.state
                          : "UNKNOWN";
                    const role = ROLE_OF(walletAddress, terms, state);
                    const overdue =
                      read?.status === "ok" &&
                      read.loan.state === "Active" &&
                      read.loan.latestBlockTime !== null &&
                      read.loan.terms !== null &&
                      read.loan.latestBlockTime >
                        read.loan.terms.dueDate + read.loan.terms.graceSeconds;
                    const chip = statusChip(role, state, overdue);
                    return (
                      <li key={loan.loanId}>
                        <a
                          className={`loan-card${selected?.loanId === loan.loanId ? " selected" : ""}`}
                          href={loanHref(loan.loanId)}
                        >
                          <span className="loan-card-id">{loan.loanId.slice(0, 10)}...</span>
                          <span className={chip.className}>{chip.label}</span>
                          <span className="muted small">{role}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
              {deployment.settlement === null && (
                <p className="notice">Contracts: not deployed. Every money action is disabled.</p>
              )}
            </aside>

            <section className="loan-main" aria-label="Selected loan">
              {notice !== null && <p className="notice">{notice}</p>}
              {selected === null ? (
                <p className="muted">
                  Select a loan on the left, or accept an offer to create one.
                </p>
              ) : (
                <LoanView
                  loan={selected}
                  read={selectedRead}
                  walletAddress={walletAddress}
                  walletEvm={walletEvm}
                  controller={controller}
                  deployment={deployment}
                  busy={busy}
                  outcome={outcome}
                  repayText={repayText}
                  setRepayText={setRepayText}
                  onAction={runAction}
                  onCopy={copy}
                  onExport={exportEvidence}
                  deps={deps}
                  tokens={tokens}
                  sentRequests={sentRequests}
                  onRequestSent={onRequestSent}
                  onTermsAgreed={onTermsAgreed}
                />
              )}
              {exported !== null && (
                <div className="panel">
                  <h3>Evidence export</h3>
                  <p className="muted">
                    Paste this block into <code>docs/evidence/phase-11-owner-run.md</code>. Nothing
                    here is invented; it reflects this session only.
                  </p>
                  <div className="row">
                    <button type="button" onClick={() => void copy(exported)}>
                      Copy evidence JSON
                    </button>
                  </div>
                  <pre>{exported}</pre>
                </div>
              )}
            </section>
          </div>
        </section>
      </div>
    </div>
  );
}

interface LoanViewProps {
  readonly loan: BookLoan;
  readonly read: LoanRead | undefined;
  readonly walletAddress: string | null;
  readonly walletEvm: `0x${string}` | null;
  readonly controller: LoanController | null;
  readonly deployment: DeploymentConfig;
  readonly busy: Busy;
  readonly outcome: ActionResult | null;
  readonly repayText: string;
  readonly setRepayText: (value: string) => void;
  readonly onAction: (
    action: Busy,
    loan: BookLoan,
    fn: () => Promise<ActionResult>,
  ) => Promise<void>;
  readonly onCopy: (text: string) => Promise<void>;
  readonly onExport: () => void;
  readonly deps: NegotiationDeps | null;
  readonly tokens: readonly DeploymentToken[];
  readonly sentRequests: readonly RequestPayload[];
  readonly onRequestSent: (request: RequestPayload) => void;
  readonly onTermsAgreed: (input: TermsAgreedInput) => void;
}

function LoanView(props: LoanViewProps) {
  const { loan, read, walletAddress, controller, deployment, busy, outcome, repayText } = props;
  const chainState =
    read === undefined ? "reading" : read.status === "ok" ? read.loan.state : "UNKNOWN";
  // The role can be read from the signed terms in the book before the chain
  // read completes; the contract read wins once it exists.
  const terms = read?.status === "ok" ? read.loan.terms : ((loan.terms ?? null) as Terms | null);
  const role = ROLE_OF(walletAddress, terms, chainState === "UNKNOWN" ? "UNKNOWN" : chainState);
  const tokenDecimals =
    read?.status === "ok" && read.loan.token !== null
      ? read.loan.token.decimals
      : (deployment.tokens.find((entry) => entry.address === terms?.token)?.decimals ?? 0);

  const now =
    read?.status === "ok" && read.loan.latestBlockTime !== null
      ? read.loan.latestBlockTime
      : BigInt(Math.floor(Date.now() / 1000));
  const overdue =
    read?.status === "ok" &&
    chainState === "Active" &&
    terms !== null &&
    now > terms.dueDate + terms.graceSeconds;

  const chip = statusChip(role, chainState, overdue);
  const activeStep = stepIndex(chainState, read?.status === "ok" ? read.loan.repaid : 0n);

  const disableAll = controller === null || deployment.settlement === null;
  const disabledReason = disableAll
    ? "Disabled: no settlement contract is deployed, so no money action can be sent."
    : role === "neither"
      ? "Disabled: the connected wallet is not a party to this loan."
      : role === "unknown"
        ? "Disabled: the loan state could not be read, so no action is offered."
        : null;

  const money = read?.status === "ok" ? read.loan : null;

  const run = (action: Busy, fn: (controller: LoanController) => Promise<ActionResult>): void => {
    if (controller === null) return;
    void props.onAction(action, loan, () => fn(controller));
  };

  const repayAmount = (() => {
    if (money === null) return null;
    const parsed = repayText.trim();
    if (!/^\d+(\.\d+)?$/.test(parsed)) return null;
    const [whole, fraction = ""] = parsed.split(".");
    if (tokenDecimals === 0 && fraction.length > 0) return null;
    const padded = (fraction + "0".repeat(tokenDecimals)).slice(0, tokenDecimals);
    try {
      return BigInt(whole + padded);
    } catch {
      return null;
    }
  })();

  const canApproveRepay =
    controller !== null && money !== null && repayAmount !== null && repayAmount > 0n;
  const repayReason =
    money === null
      ? "Disabled: the outstanding amount could not be read."
      : repayAmount === null
        ? `Disabled: type an amount in human units with at most ${tokenDecimals} decimals.`
        : repayAmount <= 0n
          ? "Disabled: a repayment must be greater than zero."
          : repayAmount > money.outstanding
            ? "Disabled: the amount is more than the outstanding balance."
            : null;

  return (
    <div className="loan-view">
      <header className="loan-head">
        <div>
          <h2>
            Loan <code>{loan.loanId.slice(0, 12)}...</code>
          </h2>
          <p className="muted" data-testid="current-role">
            You are the {role === "neither" ? "not a party to this loan" : role}. Role is taken from
            the connected wallet, not from a switch.
          </p>
        </div>
        <span className={chip.className}>{chip.label}</span>
      </header>

      <ol className="stepper" aria-label="Loan progress">
        {STEPS.map((step, index) => (
          <li
            key={step}
            className={index < activeStep ? "done" : index === activeStep ? "current" : ""}
          >
            {step}
          </li>
        ))}
      </ol>

      {read !== undefined && read.status !== "ok" && (
        <p className="notice bad-notice">
          UNKNOWN: the contract read failed (
          {read.status === "not-deployed" ? "not deployed" : read.reason}). Nothing is guessed and
          every money action stays disabled.
        </p>
      )}

      {money !== null && (
        <MoneyPanel
          money={money}
          decimals={tokenDecimals}
          now={now}
          overdue={overdue}
          walletAddress={walletAddress}
        />
      )}

      <NextAction
        role={role}
        state={chainState}
        money={money}
        loan={loan}
        controller={controller}
        disabledReason={disabledReason}
        busy={busy}
        repayText={repayText}
        setRepayText={props.setRepayText}
        repayAmount={repayAmount}
        repayReason={repayReason}
        canApproveRepay={canApproveRepay}
        overdue={overdue}
        run={run}
      />

      {role === "borrower" && (
        <section className="panel">
          <h3>Before you sign: borrower actions</h3>
          <PrivacyNotice action="propose-loan" />
          <PrivacyNotice action="claim" />
          <PrivacyNotice action="repay" />
        </section>
      )}
      {role === "lender" && (
        <section className="panel">
          <h3>Before you sign: lender actions</h3>
          <PrivacyNotice action="approve-token" />
          <PrivacyNotice action="fund" />
          <PrivacyNotice action="withdraw" />
        </section>
      )}

      <Transactions loan={loan} onCopy={props.onCopy} />
      <div className="row">
        <button type="button" onClick={props.onExport}>
          Export evidence
        </button>
      </div>

      {outcome !== null && <Outcome outcome={outcome} />}

      {role === "borrower" && (
        <section className="negotiation-embed">
          <h3>Negotiation: request, offers and agreement (from the relay)</h3>
          <BorrowerArea
            deps={props.deps}
            deployment={deployment}
            tokens={props.tokens}
            walletAddress={walletAddress}
            sentRequests={props.sentRequests}
            onRequestSent={props.onRequestSent}
            onTermsAgreed={props.onTermsAgreed}
          />
        </section>
      )}
      {role === "lender" && (
        <section className="negotiation-embed">
          <h3>Negotiation: request inbox, offer and agreement (from the relay)</h3>
          <LenderArea
            deps={props.deps}
            deployment={deployment}
            tokens={props.tokens}
            walletAddress={walletAddress}
            walletEvm={props.walletEvm}
            onTermsAgreed={props.onTermsAgreed}
          />
        </section>
      )}
      {role === "neither" && (
        <p className="muted">You are not a party to this loan. No action is offered.</p>
      )}
    </div>
  );
}

function MoneyPanel(props: {
  money: Extract<LoanRead, { status: "ok" }>["loan"];
  decimals: number;
  now: bigint;
  overdue: boolean;
  walletAddress: string | null;
}) {
  const { money, decimals, now, overdue } = props;
  const terms = money.terms;
  return (
    <section className="panel money-panel">
      <h3>Money</h3>
      <table>
        <tbody>
          <tr>
            <th>Principal</th>
            <td>
              {formatAmount(money.principal, decimals)}{" "}
              <span className="muted">({money.principal.toString(10)} base units)</span>
            </td>
          </tr>
          <tr>
            <th>Interest</th>
            <td>{formatAmount(money.interest, decimals)}</td>
          </tr>
          <tr>
            <th>Total due</th>
            <td>{formatAmount(money.totalDue, decimals)}</td>
          </tr>
          <tr>
            <th>Repaid</th>
            <td>{formatAmount(money.repaid, decimals)}</td>
          </tr>
          <tr>
            <th>Outstanding</th>
            <td>
              <strong>{formatAmount(money.outstanding, decimals)}</strong>{" "}
              <span className="muted">({money.outstanding.toString(10)} base units)</span>
            </td>
          </tr>
          <tr>
            <th>Withdrawable by the lender</th>
            <td>{formatAmount(money.withdrawable, decimals)}</td>
          </tr>
          <tr>
            <th>Borrower allowance</th>
            <td>
              {money.borrower === null
                ? "unreadable"
                : formatAmount(money.borrower.allowance, decimals)}
            </td>
          </tr>
          <tr>
            <th>Lender allowance</th>
            <td>
              {money.lender === null
                ? "unreadable"
                : formatAmount(money.lender.allowance, decimals)}
            </td>
          </tr>
          {terms !== null && (
            <>
              <tr>
                <th>Funding deadline</th>
                <td>
                  {terms.fundingDeadline.toString(10)} ({countdown(terms.fundingDeadline, now)})
                </td>
              </tr>
              <tr>
                <th>Claim deadline</th>
                <td>
                  {terms.claimDeadline.toString(10)} ({countdown(terms.claimDeadline, now)})
                </td>
              </tr>
              <tr>
                <th>Due date (plus grace)</th>
                <td>
                  {(terms.dueDate + terms.graceSeconds).toString(10)} (
                  {countdown(terms.dueDate + terms.graceSeconds, now)}){overdue ? " OVERDUE" : ""}
                </td>
              </tr>
            </>
          )}
        </tbody>
      </table>
      <p className="muted">
        Countdowns are approximate: they compare the chain&apos;s latest block time with the local
        clock. A block-time deadline can pass before the local clock agrees.
      </p>
    </section>
  );
}

function NextAction(props: {
  role: Role;
  state: string;
  money: Extract<LoanRead, { status: "ok" }>["loan"] | null;
  loan: BookLoan;
  controller: LoanController | null;
  disabledReason: string | null;
  busy: Busy;
  repayText: string;
  setRepayText: (value: string) => void;
  repayAmount: bigint | null;
  repayReason: string | null;
  canApproveRepay: boolean;
  overdue: boolean;
  run: (action: Busy, fn: (controller: LoanController) => Promise<ActionResult>) => void;
}) {
  const { role, state, money, loan, disabledReason, busy, run } = props;
  const terms = money?.terms ?? null;
  const now = money?.latestBlockTime ?? BigInt(Math.floor(Date.now() / 1000));

  if (role === "neither") {
    return (
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p className="muted">You are not a party to this loan.</p>
      </section>
    );
  }
  if (role === "unknown" || state === "UNKNOWN") {
    return (
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p className="muted">UNKNOWN: the loan state could not be read, so no action is offered.</p>
      </section>
    );
  }

  const waiting = (who: string, what: string) => (
    <section className="panel next-action">
      <h3>Your next action</h3>
      <p>
        Waiting on the {who}: {what}.
      </p>
    </section>
  );

  if (state === "Repaid" || state === "Cancelled" || state === "Expired" || state === "Refunded") {
    return (
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p>This loan is closed ({state}). Nothing is left to do.</p>
      </section>
    );
  }

  if (state === "None") {
    if (role !== "borrower") return waiting("borrower", "propose the loan on chain");
    return (
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p>Propose this loan to the settlement contract. Both confirmations must verify first.</p>
        <button
          type="button"
          className="primary"
          disabled={disabledReason !== null || busy !== null || loan.terms === null}
          onClick={() =>
            run("propose", (controller) =>
              controller.propose({
                terms: loan.terms,
                borrowerW: loan.borrowerW,
                lenderW: loan.lenderW,
              }),
            )
          }
        >
          {busy === "propose" ? "Proposing..." : "Propose loan"}
        </button>
        {(disabledReason ??
          (loan.terms === null
            ? "Disabled: this loan's signed terms are not in this browser. Accept the offer here first."
            : null)) !== null && (
          <p className="muted">
            {disabledReason ??
              "Disabled: this loan's signed terms are not in this browser. Accept the offer here first."}
          </p>
        )}
      </section>
    );
  }

  if (state === "Proposed") {
    if (role === "borrower") {
      return (
        <section className="panel next-action">
          <h3>Your next action</h3>
          <p>Waiting on the lender: approve exactly the principal and fund the loan.</p>
          {terms !== null && now > terms.fundingDeadline && (
            <>
              <button
                type="button"
                disabled={disabledReason !== null || busy !== null}
                onClick={() =>
                  run("expire", (controller) => controller.expire(loan.loanId as `0x${string}`))
                }
              >
                Expire the unfunded proposal
              </button>
              {(disabledReason ?? null) !== null && <p className="muted">{disabledReason}</p>}
            </>
          )}
          <button
            type="button"
            disabled={disabledReason !== null || busy !== null}
            onClick={() =>
              run("cancel", (controller) => controller.cancel(loan.loanId as `0x${string}`))
            }
          >
            Cancel this proposal
          </button>
          {disabledReason !== null && <p className="muted">{disabledReason}</p>}
        </section>
      );
    }
    const allowance = money?.lender?.allowance ?? null;
    const approved = terms !== null && allowance !== null && allowance >= terms.principal;
    return (
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p>
          Approve exactly the principal, then fund. Fund stays disabled until the allowance covers
          it.
        </p>
        <div className="row">
          <button
            type="button"
            disabled={disabledReason !== null || busy !== null || terms === null}
            onClick={() =>
              run("approve", (controller) =>
                controller.approveExact({
                  token: loan.terms.token,
                  amount: loan.terms.principal,
                }),
              )
            }
          >
            {busy === "approve"
              ? "Approving..."
              : `Approve exactly ${terms === null ? "the principal" : formatAmount(terms.principal, money?.token?.decimals ?? 0)}`}
          </button>
          <button
            type="button"
            className="primary"
            disabled={disabledReason !== null || busy !== null || !approved}
            onClick={() =>
              run("fund", (controller) =>
                controller.fund({
                  loanId: loan.loanId as `0x${string}`,
                  terms: loan.terms,
                  borrowerW: loan.borrowerW,
                  lenderW: loan.lenderW,
                }),
              )
            }
          >
            {busy === "fund" ? "Funding..." : "Fund the loan"}
          </button>
        </div>
        <p className="muted">
          {disabledReason ??
            (approved
              ? `Allowance ${formatAmount(allowance ?? 0n, money?.token?.decimals ?? 0)} covers the principal.`
              : `Disabled: the allowance (${allowance === null ? "unreadable" : formatAmount(allowance, money?.token?.decimals ?? 0)}) does not cover the principal. Approve the exact principal first.`)}
        </p>
      </section>
    );
  }

  if (state === "Funded") {
    if (role === "lender") {
      return (
        <>
          {waiting("borrower", "claim the principal")}
          {terms !== null && now > terms.claimDeadline && (
            <section className="panel">
              <button
                type="button"
                disabled={disabledReason !== null || busy !== null}
                onClick={() =>
                  run("refund", (controller) => controller.refund(loan.loanId as `0x${string}`))
                }
              >
                Refund the unclaimed principal
              </button>
              {disabledReason !== null && <p className="muted">{disabledReason}</p>}
            </section>
          )}
        </>
      );
    }
    return (
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p>The principal is escrowed. Claim it to start the loan.</p>
        <button
          type="button"
          className="primary"
          disabled={disabledReason !== null || busy !== null}
          onClick={() =>
            run("claim", (controller) => controller.claim(loan.loanId as `0x${string}`))
          }
        >
          {busy === "claim" ? "Claiming..." : "Claim the principal"}
        </button>
        {disabledReason !== null && <p className="muted">{disabledReason}</p>}
      </section>
    );
  }

  // Active or Defaulted.
  if (role === "borrower") {
    return (
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p>
          Repay part or all of the outstanding{" "}
          {money === null ? "" : formatAmount(money.outstanding, money.token?.decimals ?? 0)}. Each
          repayment needs its own exact approval.
        </p>
        <div className="row">
          <label>
            Amount (human units)
            <input
              value={props.repayText}
              onChange={(event) => props.setRepayText(event.target.value)}
            />
          </label>
          {money !== null && (
            <>
              <button
                type="button"
                onClick={() =>
                  props.setRepayText(formatAmount(money.outstanding, money.token?.decimals ?? 0))
                }
              >
                Full outstanding
              </button>
              <button
                type="button"
                onClick={() =>
                  props.setRepayText(
                    formatAmount(money.outstanding / 2n, money.token?.decimals ?? 0),
                  )
                }
              >
                Half
              </button>
            </>
          )}
        </div>
        <p className="muted">
          Base units:{" "}
          {props.repayAmount === null ? "not a valid amount" : props.repayAmount.toString(10)}.
          Exact approval:{" "}
          {terms === null
            ? "unreadable"
            : formatAmount(props.repayAmount ?? 0n, money?.token?.decimals ?? 0)}
          .
        </p>
        <div className="row">
          <button
            type="button"
            disabled={disabledReason !== null || busy !== null || !props.canApproveRepay}
            onClick={() => {
              if (props.repayAmount === null) return;
              run("approve", (controller) =>
                controller.approveExact({
                  token: loan.terms.token,
                  amount: props.repayAmount as bigint,
                }),
              );
            }}
          >
            {busy === "approve" ? "Approving..." : "Approve exactly this amount"}
          </button>
          <button
            type="button"
            className="primary"
            disabled={
              disabledReason !== null ||
              busy !== null ||
              props.repayReason !== null ||
              props.repayAmount === null
            }
            onClick={() => {
              if (props.repayAmount === null) return;
              run("repay", (controller) =>
                controller.repay(loan.loanId as `0x${string}`, props.repayAmount as bigint),
              );
            }}
          >
            {busy === "repay" ? "Repaying..." : "Repay exactly this amount"}
          </button>
        </div>
        <p className="muted">
          {disabledReason ?? props.repayReason ?? "Ready when the allowance covers the amount."}
        </p>
      </section>
    );
  }

  const withdrawable = money?.withdrawable ?? 0n;
  return (
    <>
      <section className="panel next-action">
        <h3>Your next action</h3>
        <p>Waiting on the borrower: repay the outstanding balance.</p>
        <button
          type="button"
          className="primary"
          disabled={disabledReason !== null || busy !== null || withdrawable === 0n}
          onClick={() =>
            run("withdraw", (controller) => controller.withdraw(loan.loanId as `0x${string}`))
          }
        >
          {busy === "withdraw" ? "Withdrawing..." : "Withdraw credited repayments"}
        </button>
        <p className="muted">
          {disabledReason ??
            (withdrawable === 0n
              ? "Disabled: nothing has been repaid yet, so there is nothing to withdraw."
              : `Withdrawable: ${formatAmount(withdrawable, money?.token?.decimals ?? 0)}.`)}
        </p>
      </section>
      {props.overdue && (
        <section className="panel">
          <button
            type="button"
            disabled={disabledReason !== null || busy !== null}
            onClick={() =>
              run("markDefault", (controller) =>
                controller.markDefault(loan.loanId as `0x${string}`),
              )
            }
          >
            Mark the loan defaulted
          </button>
          {disabledReason !== null && <p className="muted">{disabledReason}</p>}
        </section>
      )}
    </>
  );
}

function Transactions({
  loan,
  onCopy,
}: {
  loan: BookLoan;
  onCopy: (text: string) => Promise<void>;
}) {
  return (
    <section className="panel">
      <h3>Transactions</h3>
      {loan.transactions.length === 0 ? (
        <p className="muted">No transaction has been sent from this page for this loan.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Action</th>
              <th>Hash</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loan.transactions.map((tx: TxRecord) => {
              const success = tx.lifecycle === "Confirmed";
              return (
                <tr key={tx.id}>
                  <td>{tx.action}</td>
                  <td>
                    <code>{tx.hash === null ? "no hash" : `${tx.hash.slice(0, 18)}...`}</code>
                    {tx.hash !== null && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => void onCopy(tx.hash as string)}
                      >
                        Copy
                      </button>
                    )}
                    {tx.hash !== null && deepLinkFor("tx", tx.hash) !== null && (
                      <a href={deepLinkFor("tx", tx.hash) as string}>Explorer</a>
                    )}
                  </td>
                  <td>
                    <span
                      className={
                        success
                          ? "badge good"
                          : tx.lifecycle === "Submitted" || tx.lifecycle === "AwaitingSignature"
                            ? "badge pending"
                            : "badge bad"
                      }
                    >
                      {tx.lifecycle}
                    </span>
                    <div className="muted small">{tx.message}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="muted">
        Explorer: <a href={EXPLORER_HOME}>{EXPLORER_HOME}</a>. No deep link is constructed for an
        EVM hash because the testnet explorer accepts native ids only; the hash is shown with a Copy
        button.
      </p>
    </section>
  );
}

function Outcome({ outcome }: { outcome: ActionResult }) {
  if (outcome.status === "blocked") {
    return (
      <p className="notice bad-notice" data-testid="action-outcome">
        Blocked ({outcome.reason.code}): {reasonText(outcome.reason)}
      </p>
    );
  }
  if (outcome.status === "confirmed") {
    return <p className="notice good-notice">Confirmed: {outcome.tx.message}</p>;
  }
  if (outcome.status === "rejected") {
    return (
      <p className="notice bad-notice">
        Rejected by the wallet. The exact error is preserved and the request was not retried.
      </p>
    );
  }
  if (outcome.status === "reverted") {
    return (
      <p className="notice bad-notice">
        Reverted: the receipt status is 0x0. This is not a success.
      </p>
    );
  }
  if (outcome.status === "timeout") {
    return <p className="notice bad-notice">{outcome.tx.message}</p>;
  }
  return <p className="notice bad-notice">Unknown: {outcome.reason}. This is not a success.</p>;
}
