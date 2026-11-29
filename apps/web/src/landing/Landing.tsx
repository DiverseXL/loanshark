// The landing route. Every claim on this page comes from a typed source: the
// privacy table from @loanshark/privacy-footprint, the deployment state from
// /deployment.json, and the build status from ./status.ts. Nothing here is
// hand-copied, and no visual result is claimed.

import { FOOTPRINT_ACTIONS } from "@loanshark/privacy-footprint";
import { useEffect, useState } from "react";
import type { DeploymentConfig } from "../negotiation/deployment.js";
import { loadDeploymentConfig } from "../negotiation/deployment.js";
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

const FAQ: ReadonlyArray<{ readonly question: string; readonly answer: string }> = [
  {
    question: "Is loanshark live on mainnet?",
    answer:
      "No. It runs on QoreChain Diana only, with test tokens and no monetary value. The contracts in this repository are tested locally; the live status section above names exactly what has and has not been proven on Diana.",
  },
  {
    question: "Can I use real funds?",
    answer:
      "No. Every amount on this page and in the app is a test token. Nothing here is financial advice, and no real loan can be settled.",
  },
  {
    question: "Is this anonymous or zero-knowledge?",
    answer:
      "No, and the project never claims that. Request and offer contents are encrypted off-chain between the two parties. Addresses, amounts, timing, envelope sizes and settlement are public on chain. There is no zero-knowledge proof, confidential computation or FHE in this build.",
  },
  {
    question: "What exactly is private?",
    answer:
      "The request document and the offer terms are sealed to the other party, and the offer evaluation runs locally in the borrower's wallet. The relay sees that an envelope exists and who it is addressed to, but not its contents. Once the loan is proposed, the terms become public.",
  },
  {
    question: "Which wallet do I need?",
    answer:
      "QoreX, with an Ethereum (coin 60) account active. The app reads the native account and the EVM account and refuses to sign or send unless the native address decodes to the EVM account it was given.",
  },
  {
    question: "What happens if the relay is down?",
    answer:
      "Sealed request and offer exchange stops, because that traffic goes through the relay. A loan that is already on chain can still be read and settled directly from the chain, and every money action states its exact result.",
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

function SectionHead({
  eyebrow,
  id,
  title,
  lede,
}: {
  readonly eyebrow: string;
  readonly id: string;
  readonly title: string;
  readonly lede?: string;
}) {
  return (
    <header className="section-head">
      <span className="eyebrow">{eyebrow}</span>
      <h2 id={id}>{title}</h2>
      {lede === undefined ? null : <p className="section-lede">{lede}</p>}
    </header>
  );
}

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

  const repoUrl = (import.meta.env as { readonly VITE_REPO_URL?: string }).VITE_REPO_URL;

  return (
    <div className="landing">
      <section className="hero" aria-labelledby="landing-title">
        <Hero engineLoader={engineLoader} />
      </section>

      <section id="how-it-works" className="landing-section" aria-labelledby="how-title">
        <SectionHead
          eyebrow="The flow"
          id="how-title"
          title="how it works"
          lede="Seven steps from a sealed request to a settled loan. Each one names what stays private and what becomes public."
        />
        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step.title} className="step">
              <span className="step-number" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="step-body">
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

      <section id="privacy" className="landing-section" aria-labelledby="privacy-title">
        <SectionHead
          eyebrow="The boundary"
          id="privacy-title"
          title="private and public"
          lede="One row per action, generated from packages/privacy-footprint. Addresses, amounts, timing and envelope sizes are not hidden by encryption."
        />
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
        <p className="muted table-note">
          The table is data, not marketing: a test compares it with the footprint module.
        </p>
      </section>

      <section id="status" className="landing-section" aria-labelledby="live-title">
        <SectionHead
          eyebrow="Status"
          id="live-title"
          title="what is live"
          lede="Nothing is promoted by opinion. A status may say PROVEN ON DIANA only when the named evidence file exists and is non-blank."
        />

        {deployment === null ? (
          <p className="muted">reading /deployment.json...</p>
        ) : deployment.settlement === null ? (
          <div className="deployment-card empty">
            <span className="deployment-label">Settlement</span>
            <p className="deployment-value">contracts: not deployed</p>
            <p className="muted">
              No address is written into this page. Every money action in the app is disabled while
              this is null.
            </p>
          </div>
        ) : (
          <div className="deployment-card">
            <span className="deployment-label">Settlement</span>
            <p className="deployment-value">
              <code>{deployment.settlement}</code>
            </p>
            <p className="muted">Chain {deployment.chainId}</p>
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

      <section id="faq" className="landing-section landing-faq" aria-labelledby="faq-title">
        <SectionHead
          eyebrow="Questions"
          id="faq-title"
          title="frequently asked"
          lede="Straight answers about the testnet, the privacy boundary and the parts that are not built."
        />
        <div className="faq-list">
          {FAQ.map((item) => (
            <details key={item.question} className="faq-item">
              <summary>
                <span>{item.question}</span>
                <span className="faq-marker" aria-hidden="true">
                  +
                </span>
              </summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="landing-section" aria-labelledby="built-title">
        <SectionHead eyebrow="Credits" id="built-title" title="built with" />
        <div className="built-grid">
          <p>
            QoreSeal for sealed envelopes, QoreSign for hybrid ML-DSA-87 signatures, and QoreX for
            the wallet connection. The settlement is a test-token ERC-20 flow on QoreChain Diana.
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
        </div>
      </section>

      <section className="landing-cta" aria-labelledby="cta-title">
        <div>
          <span className="eyebrow">Diana testnet</span>
          <h2 id="cta-title">Start with a sealed request.</h2>
          <p>
            Connect QoreX, open a request or reply to one, and settle only when both sides sign.
          </p>
        </div>
        <a className="cta-button" href="#/loans">
          launch the app
        </a>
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
