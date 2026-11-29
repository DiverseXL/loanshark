// Static checks for the landing. These read files, not a rendered page.
//
// The PROVEN ON DIANA rule is the important one: a status item may claim it only
// when the evidence file it names exists and has content. Nothing in this phase
// is marked proven, and this test would fail if a blank placeholder were used to
// justify the claim.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRIVACY_SUMMARY } from "../src/landing/privacy-summary.js";
import { LANDING_STATUS, type LandingState } from "../src/landing/status.js";

const ROOT = new URL("../../../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, ROOT), "utf8");
const exists = (path: string): boolean => {
  try {
    return statSync(new URL(path, ROOT)).isFile();
  } catch {
    return false;
  }
};

const landingFiles = readdirSync(new URL("apps/web/src/landing/", ROOT))
  .filter((name) => name.endsWith(".ts") || name.endsWith(".tsx"))
  .map((name) => ({ name, text: read(`apps/web/src/landing/${name}`) }));

describe("LANDING_STATUS", () => {
  it("uses only the three declared states", () => {
    const allowed = new Set<LandingState>([
      "BUILT AND TESTED LOCALLY",
      "PROVEN ON DIANA",
      "NOT BUILT",
    ]);
    for (const item of LANDING_STATUS) expect(allowed.has(item.state)).toBe(true);
  });

  it("names an evidence file that exists for every item", () => {
    for (const item of LANDING_STATUS) {
      expect(exists(item.evidencePath), `${item.id}: ${item.evidencePath}`).toBe(true);
      expect(read(item.evidencePath).trim().length).toBeGreaterThan(0);
    }
  });

  it("refuses PROVEN ON DIANA without an existing, non-blank evidence file", () => {
    for (const item of LANDING_STATUS) {
      if (item.state !== "PROVEN ON DIANA") continue;
      expect(exists(item.evidencePath)).toBe(true);
      expect(read(item.evidencePath).trim().length).toBeGreaterThan(0);
    }
    const proven = LANDING_STATUS.filter((item) => item.state === "PROVEN ON DIANA");
    expect(proven, "this phase must not promote anything to proven").toHaveLength(0);
  });
});

describe("the landing privacy summary", () => {
  const summary = JSON.stringify(PRIVACY_SUMMARY);

  it("uses plain words: no internal identifiers, hash names or key names", () => {
    for (const word of ["qor1", "keccak", "SHA", "ML-KEM", "calldata", "loanId"]) {
      expect(new RegExp(`\\b${word}\\b`, "i").test(summary), word).toBe(false);
    }
  });

  it("states that private transfers are not claimed", () => {
    expect(summary).toContain("We do not claim private transfers.");
  });
});

describe("landing source", () => {
  const ALLOWED = new Set([
    "https://github.com/stackedlol/ascii-sharks",
    "https://openfontlicense.org",
    "https://explore.qore.network",
  ]);

  it("names no external URL other than the credits and the verified explorer home", () => {
    for (const file of landingFiles) {
      for (const match of file.text.matchAll(/https?:\/\/[^"'`\s)]+/g)) {
        expect(ALLOWED.has(match[0]), `${file.name}: ${match[0]}`).toBe(true);
      }
    }
  });

  it("contains no eval and no remote font host", () => {
    for (const file of landingFiles) {
      expect(/\beval\s*\(/.test(file.text), file.name).toBe(false);
      expect(/fonts\.googleapis|fonts\.gstatic/.test(file.text), file.name).toBe(false);
    }
  });

  it("keeps the production CSP at font-src 'self' with no unsafe-eval", () => {
    const html = read("apps/web/index.html");
    expect(html).toContain("font-src 'self'");
    expect(html).not.toContain("unsafe-eval");
    expect(html).not.toMatch(/font-src[^;]*data:/);
  });
});
