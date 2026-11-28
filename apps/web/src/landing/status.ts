// What the landing page is allowed to say is live.
//
// The rule for PROVEN ON DIANA is enforced in a test: the named evidence file
// must exist and must not be blank. Nothing here is promoted by opinion, and
// this phase did not mark anything proven on Diana.

export type LandingState = "BUILT AND TESTED LOCALLY" | "PROVEN ON DIANA" | "NOT BUILT";

export interface LandingStatusItem {
  readonly id: string;
  readonly label: string;
  readonly state: LandingState;
  /** Repository-relative path to the evidence that supports the state. */
  readonly evidencePath: string;
  readonly note: string;
}

export const LANDING_STATUS: readonly LandingStatusItem[] = [
  {
    id: "sealed-negotiation",
    label: "Sealed request and offer",
    state: "BUILT AND TESTED LOCALLY",
    evidencePath: "docs/evidence/phase-10-result.md",
    note: "QoreSeal envelopes, both recipient cards and bindings, with real ML-DSA verification.",
  },
  {
    id: "signed-terms",
    label: "Signed terms and confirmations",
    state: "BUILT AND TESTED LOCALLY",
    evidencePath: "docs/evidence/phase-09b-result.md",
    note: "Both confirmations are verified against the keys registered on chain before a proposal.",
  },
  {
    id: "settlement",
    label: "Settlement contracts",
    state: "BUILT AND TESTED LOCALLY",
    evidencePath: "docs/evidence/phase-03-result.md",
    note: "Full lifecycle on an in-process Hardhat network. This repository deploys nothing.",
  },
  {
    id: "money-flows",
    label: "Loan dashboard and money flows",
    state: "BUILT AND TESTED LOCALLY",
    evidencePath: "docs/evidence/phase-11-result.md",
    note: "Exact approvals, the signed-terms gate and a contract read-back after every send.",
  },
  {
    id: "landing",
    label: "This landing page",
    state: "BUILT AND TESTED LOCALLY",
    evidencePath: "docs/evidence/phase-12-result.md",
    note: "Behaviour is tested; the visual check is owner-supplied and still pending.",
  },
  {
    id: "live-loan",
    label: "A live loan on Diana",
    state: "NOT BUILT",
    evidencePath: "docs/evidence/phase-11-owner-run.md",
    note: "The owner-run lifecycle has not been supplied. No live loan exists in this repository.",
  },
];
