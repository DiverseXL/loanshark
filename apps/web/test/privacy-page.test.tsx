// @vitest-environment jsdom
//
// The privacy reference page. It is the full table, generated from
// @loanshark/privacy-footprint, on its own route. The test checks the row count
// and the labels against the module rather than against a copy.

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FOOTPRINT_ACTIONS } from "@loanshark/privacy-footprint";
import { PrivacyPage } from "../src/landing/PrivacyPage.js";

afterEach(cleanup);

describe("#/privacy", () => {
  it("renders one row per footprint action, with the module's labels", () => {
    render(<PrivacyPage />);
    const table = screen.getByRole("table");
    const rows = table.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(FOOTPRINT_ACTIONS.length);
    for (const [index, action] of FOOTPRINT_ACTIONS.entries()) {
      expect(rows[index]?.querySelector("th")?.textContent).toBe(action.label);
    }
  });

  it("carries the shared wordmark and a way back to the home page", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("link", { name: "loanshark" }).getAttribute("href")).toBe("#/");
    expect(screen.getByRole("link", { name: "back to the home page" }).getAttribute("href")).toBe(
      "#/",
    );
  });

  it("has a visible caption saying it is the technical reference", () => {
    render(<PrivacyPage />);
    const caption = screen.getByRole("table").querySelector("caption");
    expect(caption).not.toBeNull();
    expect(caption?.textContent ?? "").toContain("Technical reference");
  });
});
