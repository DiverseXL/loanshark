// The landing route. Every claim on this page comes from a typed source: the
// privacy table from @loanshark/privacy-footprint, the deployment state from
// /deployment.json, and the build status from ./status.ts. Nothing here is
// hand-copied, and no visual result is claimed.

import { FOOTPRINT_ACTIONS } from "@loanshark/privacy-footprint";
import { useEffect, useState } from "react";
import type { DeploymentConfig } from "../negotiation/deployment.js";
import { loadDeploymentConfig, NOT_DEPLOYED } from "../negotiation/deployment.js";
import { Wordmark } from "../Wordmark.js";
import type { EngineLoader } from "./Hero.js";
import { Hero } from "./Hero.js";
import { LANDING_STATUS } from "./status.js";

const STEPS: ReadonlyArray<{
  readonly title: string;
  readonly text: string;
  readonly privatePart: string;
  readonly publicPart: string;
}> = [
  {
    title: "request sealed",
    text: "The borrower writes the amount, purpose and repayment plan, and it is sealed to one lender.",
    privatePart: "the request document",
    publicPart: "that a request exists, if the relay carries it",
  },
  {
    title: "offer sealed and signed",
    text: "The lender replies with exact terms and signs them, sealed back to the borrower.",
    privatePart: "the terms and any note",
    publicPart: "that an offer was sent, and between which addresses",
  },
  {
    title: "terms checked",
    text: "The borrower's wallet evaluates the terms against the request before agreeing to anything.",
    privatePart: "the local evaluation",
    publicPart: "nothing: the check is local",
  },
  {
    title: "both sign",
    text: "Each side signs the same terms; both signatures are verified against the keys registered on chain.",
    privatePart: "the confirmation contents",
    publicPart: "the addresses and the signature validity window",
  },
  {
    title: "propose",
    text: "One transaction writes the agreed terms and their commitment to the settlement contract.",
    privatePart: "nothing: the terms become public here",
    publicPart: "the terms, the commitment and both addresses",
  },
  {
    title: "fund and claim",
    text: "The lender approves exactly the principal, funds it, and the borrower claims it.",
    privatePart: "nothing: token movements are public",
    publicPart: "amounts, timing and balances",
  },
  {
    title: "repay and withdraw",
    text: "The borrower repays the exact remaining amount; the lender withdraws what was repaid.",
    privatePart: "nothing: repayments are public",
    publicPart: "amounts, timing and the final state",
  },
];

const CREDIT_LINKS = {
  sharks: "https://github.com/stackedlol/ascii-sharks",
  ofl: "https://openfontlicense.org",
} as const;

// The only explorer link this phase ships: the home page, which Step 11
// verified read-only. No EVM deep link is constructed because no EVM route was
// verified to work with a testnet hash without switching networks.
const EXPLORER_HOME = "https://explore.qore.network";

function CopyAddress({ label, value }: { readonly label: string; readonly value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className="address-row">
      <span className="address-label">{label}</span>
      <code>{value}</code>
      <button
        type="button"
        onClick={() => {
          const clipboard = navigator.clipboard;
          if (clipboard === undefined) return;
          void clipboard.writeText(value).then(() => setCopied(true));
        }}
      >
        {copied ? "copied" : "copy"}
      </button>
    </li>
  );
}

export function Landing({ engineLoader }: { readonly engineLoader?: EngineLoader | undefined }) {
  const [deployment, setDeployment] = useState<DeploymentConfig | null>(null);

  useEffect(() => {
    let live = true;
    void loadDeploymentConfig().then((config) => {
      if (live) setDeployment(config);
    });
    return () => {
      live = false;
    };
  }, []);

  const repoUrl = import.meta.env["VITE_REPO_URL"] as string | undefined;

  return (
    <div className="landing">
      <section className="hero" aria-labelledby="landing-title">
        <Hero engineLoader={engineLoader} />
      </section>

      <section id="how-it-works" className="landing-section" aria-labelledby="how-title">
        <h2 id="how-title">how it works</h2>
        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step.title} className="step">
              <span className="step-number" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
                <p className="step-tags">
                  <span className="tag private">private: {step.privatePart}</span>
                  <span className="tag public">public: {step.publicPart}</span>
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section" aria-labelledby="privacy-title">
        <h2 id="privacy-title">private and public</h2>
        <p className="muted">
          One row per action, generated from <code>packages/privacy-footprint</code>. Addresses,
          amounts, timing and envelope sizes are not hidden by encryption.
        </p>
        <div className="table-scroll">
          <table className="footprint-table">
            <thead>
              <tr>
                <th scope="col">action</th>
                <th scope="col">encrypted</th>
                <th scope="col">relay sees</th>
                <th scope="col">public on-chain</th>
                <th scope="col">not claimed private</th>
              </tr>
            </thead>
            <tbody>
              {FOOTPRINT_ACTIONS.map((action) => (
                <tr key={action.id}>
                  <th scope="row">{action.label}</th>
                  <td>{action.encryptedOffChain.join("; ")}</td>
                  <td>{action.relaySees.join("; ")}</td>
                  <td>
                    {action.publicOnChain.length === 0
                      ? "nothing"
                      : action.publicOnChain.join("; ")}
                  </td>
                  <td>{action.notPrivate.join("; ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="landing-section" aria-labelledby="live-title">
        <h2 id="live-title">what is live</h2>
        {deployment === null ? (
          <p className="muted">reading /deployment.json...</p>
        ) : deployment.settlement === null ? (
          <p className="notice">contracts: not deployed</p>
        ) : (
          <div className="live-contracts">
            <p>
              settlement: <code>{deployment.settlement}</code> on chain {deployment.chainId}.
            </p>
            <ul className="address-list">
              <CopyAddress label="settlement" value={deployment.settlement} />
              {deployment.tokens.map((token) => (
                <CopyAddress key={token.address} label={token.label} value={token.address} />
              ))}
            </ul>
            <p className="muted">
              <a href={EXPLORER_HOME} rel="noreferrer noopener" target="_blank">
                explorer home
              </a>{" "}
              - no address deep link is built, because none was verified for EVM addresses on the
              testnet without switching networks.
            </p>
          </div>
        )}

        <ul className="status-list">
          {LANDING_STATUS.map((item) => (
            <li key={item.id} className="status-item">
              <span
                className={
                  item.state === "PROVEN ON DIANA"
                    ? "badge good"
                    : item.state === "NOT BUILT"
                      ? "badge bad"
                      : "badge pending"
                }
              >
                {item.state}
              </span>
              <div>
                <strong>{item.label}</strong>
                <p className="muted">{item.note}</p>
                <code className="evidence-path">{item.evidencePath}</code>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-section" aria-labelledby="built-title">
        <h2 id="built-title">built with</h2>
        <p>
          QoreSeal for sealed envelopes, QoreSign for hybrid ML-DSA-87 signatures, and QoreX for the
          wallet connection. The settlement is a test-token ERC-20 flow on QoreChain Diana.
        </p>
        <p className="credits">
          The hero is{" "}
          <a href={CREDIT_LINKS.sharks} rel="noreferrer noopener" target="_blank">
            ascii-sharks
          </a>{" "}
          by drewdi, MIT, vendored at a pinned commit. Major Mono Display and JetBrains Mono are
          self-hosted under the{" "}
          <a href={CREDIT_LINKS.ofl} rel="noreferrer noopener" target="_blank">
            SIL Open Font License 1.1
          </a>
          . Full notices are in THIRD_PARTY_NOTICES.md.
        </p>
      </section>

      <footer className="landing-footer">
        <Wordmark className="footer-wordmark" />
        <p>Apache-2.0. Testnet demo, test tokens, no real funds. Not financial advice.</p>
        {repoUrl !== undefined && repoUrl !== "" && (
          <p>
            <a href={repoUrl} rel="noreferrer noopener" target="_blank">
              source repository
            </a>
          </p>
        )}
      </footer>
    </div>
  );
}
