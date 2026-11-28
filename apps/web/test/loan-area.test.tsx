// @vitest-environment jsdom
//
// Component tests for the loan area with a MOCK controller and a MOCK wallet
// reading (labelled). No provider is created, no chain is contacted and no
// transaction can be sent: the injected controller is a plain object.
//
// The controller's real behaviour is covered by
// packages/contracts/test/loan-controller.test.ts on the in-process Hardhat
// network. These tests cover rendering: role, statuses, disabled reasons and the
// UNKNOWN state.

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { LoanRead, LoanStateView, ActionResult, Terms } from "@loanshark/loan-controller";
import type { DeploymentConfig } from "../src/negotiation/deployment.js";
import { NOT_DEPLOYED } from "../src/negotiation/deployment.js";
import {
  LoanArea,
  ROLE_OF,
  countdown,
  statusChip,
  stepIndex,
  type LoanAreaProps,
} from "../src/loans/LoanArea.js";
import type { BookLoan } from "../src/loans/book.js";

const TOKEN = "0x97143B771D34ddb9130b807b135Ae675A5a963CA";
// The Step 11a account: this qor1 decodes to 0xbdbe...
const W = "qor1hklqwsqwncrmfc9m772mclkdfesz3zpv4eykrn";
const EVM = "0xbdbe07400e9e07b4e0bbf795bc7ecd4e6028882c";
const OTHER = "0x00000000000000000000000000000000000000aa";
const LOAN_ID = `0x${"ab".repeat(32)}`;

const deployment: DeploymentConfig = {
  ...NOT_DEPLOYED,
  tokens: [{ label: "TestUSD", address: TOKEN, decimals: 6 }],
};

const deployedConfig: DeploymentConfig = {
  ...deployment,
  settlement: "0x0000000000000000000000000000000000000099",
};

const terms = (overrides: Partial<Terms> = {}): Terms => ({
  borrower: EVM,
  lender: OTHER,
  token: TOKEN,
  principal: 1_000_000n,
  interest: 50_000n,
  dueDate: 2_000_000n,
  graceSeconds: 300n,
  fundingDeadline: 1_900_000n,
  claimDeadline: 1_950_000n,
  salt: `0x${"11".repeat(32)}`,
  ...overrides,
});

const loanView = (overrides: Partial<LoanStateView> = {}): LoanStateView => ({
  loanId: LOAN_ID,
  state: "Proposed",
  stateCode: 1,
  terms: terms(),
  token: { label: "TestUSD", address: TOKEN, decimals: 6 },
  principal: 1_000_000n,
  interest: 50_000n,
  totalDue: 1_050_000n,
  repaid: 0n,
  outstanding: 0n,
  withdrawable: 0n,
  borrower: { address: EVM, balance: 10_000_000n, allowance: 0n },
  lender: { address: OTHER, balance: 10_000_000n, allowance: 0n },
  latestBlockTime: 1_000_000n,
  ...overrides,
});

const bookEntry = (overrides: Partial<BookLoan> = {}): BookLoan => ({
  loanId: LOAN_ID,
  borrowerW: W,
  lenderW: "qor1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq",
  terms: terms(),
  transactions: [],
  ...overrides,
});

interface FakeController {
  readLoan: (loanId: string) => Promise<LoanRead>;
  propose: () => Promise<ActionResult>;
  approveExact: () => Promise<ActionResult>;
  fund: () => Promise<ActionResult>;
  claim: () => Promise<ActionResult>;
  repay: () => Promise<ActionResult>;
  withdraw: () => Promise<ActionResult>;
  cancel: () => Promise<ActionResult>;
  expire: () => Promise<ActionResult>;
  refund: () => Promise<ActionResult>;
  markDefault: () => Promise<ActionResult>;
}

const fakeController = (read: LoanRead, fundResult?: ActionResult): FakeController => {
  const notCalled: ActionResult = {
    status: "blocked",
    reason: { code: "BUSY", message: "not called in this test" },
  };
  return {
    readLoan: async () => read,
    propose: async () => notCalled,
    approveExact: async () => notCalled,
    fund: async () => fundResult ?? notCalled,
    claim: async () => notCalled,
    repay: async () => notCalled,
    withdraw: async () => notCalled,
    cancel: async () => notCalled,
    expire: async () => notCalled,
    refund: async () => notCalled,
    markDefault: async () => notCalled,
  };
};

function Harness(
  props: Partial<LoanAreaProps> & {
    controller: FakeController | null;
    book: BookLoan[];
    selectedId: string | null;
    deployment?: DeploymentConfig;
  },
) {
  const [book, setBook] = useState<BookLoan[]>(props.book);
  return (
    <LoanArea
      deps={null}
      deployment={props.deployment ?? deployment}
      tokens={deployment.tokens}
      walletAddress={props.walletAddress !== undefined ? props.walletAddress : W}
      walletEvm={null}
      provider={null}
      sentRequests={[]}
      onRequestSent={() => undefined}
      book={book}
      onBookChange={setBook}
      selectedId={props.selectedId}
      controllerOverride={props.controller as never}
    />
  );
}

afterEach(() => cleanup());

describe("role detection comes from the wallet", () => {
  it("shows the borrower view when the wallet decodes to the borrower", async () => {
    render(
      <Harness
        controller={fakeController({ status: "ok", loan: loanView() })}
        book={[bookEntry()]}
        selectedId={LOAN_ID}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId("current-role").textContent).toContain("You are the borrower");
    });
  });

  it("shows the lender view when the wallet decodes to the lender", async () => {
    render(
      <Harness
        controller={fakeController({
          status: "ok",
          loan: loanView({ terms: terms({ borrower: OTHER, lender: EVM }) }),
        })}
        book={[bookEntry({ terms: terms({ borrower: OTHER, lender: EVM }) })]}
        selectedId={LOAN_ID}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId("current-role").textContent).toContain("You are the lender");
    });
  });

  it("shows the not-a-party state when the wallet is neither party", async () => {
    render(
      <Harness
        controller={fakeController({
          status: "ok",
          loan: loanView({
            terms: terms({ borrower: OTHER, lender: "0x00000000000000000000000000000000000000bb" }),
          }),
        })}
        book={[
          bookEntry({
            terms: terms({ borrower: OTHER, lender: "0x00000000000000000000000000000000000000bb" }),
          }),
        ]}
        selectedId={LOAN_ID}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId("current-role").textContent).toContain("not a party to this loan");
    });
  });

  it("maps an unreadable state to the UNKNOWN role", () => {
    expect(ROLE_OF(W, terms(), "UNKNOWN")).toBe("unknown");
  });
});

describe("statuses", () => {
  it("labels the five chips the brief names", () => {
    expect(statusChip("lender", "Proposed", false).label).toBe("Waiting on you");
    expect(statusChip("borrower", "Proposed", false).label).toBe("Waiting on them");
    expect(statusChip("borrower", "Active", false).label).toBe("Active");
    expect(statusChip("borrower", "Active", true).label).toBe("Overdue");
    expect(statusChip("borrower", "Repaid", false).label).toBe("Closed");
    expect(statusChip("borrower", "UNKNOWN", false).label).toBe("UNKNOWN");
  });

  it("advances the stepper with the contract state", () => {
    expect(stepIndex("None", 0n)).toBe(2);
    expect(stepIndex("Proposed", 0n)).toBe(3);
    expect(stepIndex("Funded", 0n)).toBe(4);
    expect(stepIndex("Active", 0n)).toBe(5);
    expect(stepIndex("Active", 1n)).toBe(6);
    expect(stepIndex("Repaid", 0n)).toBe(7);
  });

  it("renders every transaction state without showing a failure as success", () => {
    const base = {
      hash: `0x${"cd".repeat(32)}` as const,
      receiptStatus: null,
      blockNumber: null,
      publicFields: [],
    };
    const loan = bookEntry({
      transactions: [
        {
          ...base,
          id: "tx-1",
          action: "fund",
          lifecycle: "Reverted",
          error: null,
          message: "reverted",
        },
        {
          ...base,
          id: "tx-2",
          action: "fund",
          lifecycle: "Rejected",
          error: { code: 4001 },
          message: "rejected",
        },
        {
          ...base,
          id: "tx-3",
          action: "fund",
          lifecycle: "Timeout",
          error: null,
          message: "timeout",
        },
        {
          ...base,
          id: "tx-4",
          action: "fund",
          lifecycle: "Unknown",
          error: null,
          message: "unknown",
        },
      ],
    });
    render(
      <Harness
        controller={fakeController({ status: "ok", loan: loanView() })}
        book={[loan]}
        selectedId={LOAN_ID}
      />,
    );
    for (const label of ["Reverted", "Rejected", "Timeout", "Unknown"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText("Confirmed")).toBeNull();
  });
});

describe("disabled states", () => {
  it("says contracts are not deployed and disables money actions", () => {
    render(
      <Harness
        controller={null}
        deployment={{ ...deployment, settlement: null }}
        book={[bookEntry()]}
        selectedId={LOAN_ID}
      />,
    );
    expect(screen.getAllByText(/not deployed/i).length).toBeGreaterThan(0);
    const buttons = screen.getAllByRole("button") as HTMLButtonElement[];
    expect(buttons.some((button) => button.disabled)).toBe(true);
  });

  it("shows a blocked commitment result and never a success", async () => {
    const blocked: ActionResult = {
      status: "blocked",
      reason: {
        code: "COMMITMENT_MISMATCH",
        field: "loanId",
        message:
          "The commitment recomputed from the signed terms is 0xaa, but the loan id is 0xbb.",
      },
    };
    render(
      <Harness
        controller={fakeController(
          {
            status: "ok",
            loan: loanView({
              terms: terms({ borrower: OTHER, lender: EVM }),
              lender: { address: EVM, balance: 10_000_000n, allowance: 2_000_000n },
            }),
          },
          blocked,
        )}
        book={[bookEntry({ terms: terms({ borrower: OTHER, lender: EVM }) })]}
        selectedId={LOAN_ID}
        deployment={deployedConfig}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: /fund the loan/i }));
    await waitFor(() => {
      expect(screen.getByTestId("action-outcome").textContent).toContain("COMMITMENT_MISMATCH");
    });
  });

  it("renders UNKNOWN when the chain read fails, and offers no action", async () => {
    render(
      <Harness
        controller={fakeController({
          status: "unknown",
          reason: "the RPC endpoint refused the call",
        })}
        book={[bookEntry()]}
        selectedId={LOAN_ID}
      />,
    );
    expect(
      (await screen.findAllByText(/UNKNOWN: the contract read failed/i)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/no action is offered/i)).toBeTruthy();
  });
});

describe("countdowns", () => {
  it("are labelled approximate and say passed when the deadline is behind", () => {
    expect(countdown(1_000n, 1_001n)).toBe("passed");
    expect(countdown(1_000n + 7_200n, 1_000n)).toContain("about 2h");
  });
});
