// Readiness: a read-only statement of what the runtime deployment config says.
// It performs no write, sends no transaction and asks for no key (ADR-0022).

import type { DeploymentConfig } from "../negotiation/deployment.js";
import type { DealsState } from "./useDeals.js";

interface ReadinessPageProps {
  readonly deployment: DeploymentConfig;
  readonly state: DealsState;
}

export function ReadinessPage({ deployment, state }: ReadinessPageProps) {
  const deployed = deployment.settlement !== null;
  const range = state.data?.range ?? null;
  return (
    <div className="readiness-page">
      <section className="card" aria-labelledby="readiness-heading">
        <h2 id="readiness-heading">Deployment readiness</h2>
        <p className="muted">
          Read-only. Nothing on this page sends a transaction, deploys a contract or stores a key.
        </p>
        <div className="table-scroll">
          <table className="data-table">
            <tbody>
              <tr>
                <th scope="row">Settlement contract</th>
                <td className="address">{deployment.settlement ?? "not deployed"}</td>
              </tr>
              <tr>
                <th scope="row">Deployment block</th>
                <td>
                  {deployment.deploymentBlock === null ? (
                    <span className="unknown-inline">
                      Unknown: deployment.json has no deploymentBlock, so discovery will not scan
                      from block zero.
                    </span>
                  ) : (
                    deployment.deploymentBlock
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">EVM chain id</th>
                <td>{deployment.chainId}</td>
              </tr>
              <tr>
                <th scope="row">Allowlisted tokens</th>
                <td>
                  {deployment.tokens.length === 0 ? (
                    "none recorded"
                  ) : (
                    <ul className="address-list">
                      {deployment.tokens.map((token) => (
                        <li key={token.address}>
                          {token.label} - <code>{token.address}</code> - {token.decimals} decimals
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">Discovery</th>
                <td>
                  {state.data === null
                    ? "not read yet"
                    : state.data.status === "unknown"
                      ? `UNKNOWN: ${state.data.reason}`
                      : `read; largest accepted log range ${range ?? "unknown"} blocks`}
                </td>
              </tr>
              <tr>
                <th scope="row">Money actions</th>
                <td>{deployed ? "enabled only when state and deadline allow" : "disabled"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="card" aria-labelledby="owner-heading">
        <h2 id="owner-heading">Owner run</h2>
        <p>
          A live two-party run needs the owner's deployment record, two Chrome profiles and the
          checklist in <code>docs/evidence/phase-14-owner-checklist.md</code>. Every result field
          there is blank until the owner runs it.
        </p>
      </section>
    </div>
  );
}
