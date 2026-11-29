// The full privacy reference, on its own route.
//
// The landing page summarises the boundary in three cards; this page is the
// technical reference. Every row comes from @loanshark/privacy-footprint, so
// the data is the same module the acceptance tests check against the contract
// ABI. This route is a separate async chunk because it is not part of the
// landing page's first paint.
//
// No copy here broadens a claim: the table is generated, not written.

import { FOOTPRINT_ACTIONS } from "@loanshark/privacy-footprint";
import { Wordmark } from "../Wordmark.js";

export function PrivacyPage() {
  return (
    <div className="privacy-page">
      <header className="privacy-head">
        <Wordmark className="privacy-wordmark" />
        <a className="privacy-back" href="#/">
          back to the home page
        </a>
      </header>

      <h1>Privacy details, action by action</h1>
      <p className="privacy-lede">
        The home page keeps this short. This page is the full reference: one row per action, taken
        directly from the typed privacy footprint in <code>packages/privacy-footprint</code>.
        Encryption protects what you write. It does not hide that a loan happened, and addresses,
        amounts and timing are public.
      </p>

      <div className="privacy-table-scroll">
        <table className="footprint-table">
          <caption>
            Technical reference: every action, what is encrypted off-chain, what the relay server
            can see, what is public on chain, and what is not hidden.
          </caption>
          <thead>
            <tr>
              <th scope="col">action</th>
              <th scope="col">encrypted off-chain</th>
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
                  {action.publicOnChain.length === 0 ? "nothing" : action.publicOnChain.join("; ")}
                </td>
                <td>{action.notPrivate.join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="privacy-footnote">
        This table is data, not marketing: a test compares it with the footprint module, and the
        module is checked against the committed contract ABI.
      </p>
    </div>
  );
}
