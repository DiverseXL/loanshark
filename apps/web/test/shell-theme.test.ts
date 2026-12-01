// The product shell palette is a requirement, not a preference.
//
// These checks read the `--shell-*` token block from app.css and compute the
// WCAG contrast ratio for every text/background pair the shell uses. A pair
// below 4.5:1 (AA for normal text) fails here, not in a review later.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");

function shellVariables(): Map<string, string> {
  const start = CSS.indexOf(".product-shell {");
  const end = CSS.indexOf("}", start);
  if (start < 0 || end < 0) throw new Error("the product shell block was not found in app.css");
  const block = CSS.slice(start, end);
  const map = new Map<string, string>();
  for (const match of block.matchAll(/--shell-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)) {
    map.set(match[1] ?? "", (match[2] ?? "").toLowerCase());
  }
  return map;
}

const vars = shellVariables();
const value = (name: string): string => {
  const found = vars.get(name);
  if (found === undefined) throw new Error(`missing --shell-${name}`);
  return found;
};

function channel(byte: number): number {
  const scaled = byte / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 0xff) +
    0.7152 * channel((n >> 8) & 0xff) +
    0.0722 * channel(n & 0xff)
  );
}

function contrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("the product shell palette", () => {
  it("uses the shared navy and teal", () => {
    expect(value("bg")).toBe("#090917");
    expect(value("teal")).toBe("#40e0d0");
  });

  it("keeps every text pair at WCAG AA or better", () => {
    const pairs: Array<[string, string, string]> = [
      ["ink on bg", "ink", "bg"],
      ["ink on surface", "ink", "surface"],
      ["soft on bg", "soft", "bg"],
      ["muted on surface", "muted", "surface"],
      ["muted on bg", "muted", "bg"],
      ["teal on bg", "teal", "bg"],
      ["teal on surface", "teal", "surface"],
      ["amber on surface", "amber", "surface"],
      ["warn on surface", "warn", "surface"],
      ["danger on surface", "danger", "surface"],
      ["ok on surface", "ok", "surface"],
      ["bg on teal (primary button)", "bg", "teal"],
    ];
    for (const [label, foreground, background] of pairs) {
      const ratio = contrast(value(foreground), value(background));
      expect(ratio, `${label} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the agreed type, radius and spacing scales", () => {
    expect(CSS).toMatch(/--text-title-size:\s*40px;/);
    expect(CSS).toMatch(/--text-title-line:\s*44px;/);
    expect(CSS).toMatch(/--text-kpi-size:\s*34px;/);
    expect(CSS).toMatch(/--text-card-title-size:\s*18px;/);
    expect(CSS).toMatch(/--text-body-size:\s*15px;/);
    expect(CSS).toMatch(/--text-small-size:\s*13px;/);
    expect(CSS).toMatch(/--text-label-size:\s*12px;/);
    expect(CSS).toMatch(/--radius-card:\s*16px;/);
    expect(CSS).toMatch(/--radius-control:\s*10px;/);
    expect(CSS).toMatch(/--radius-pill:\s*999px;/);
    for (const step of [4, 8, 12, 16, 24, 32, 48]) {
      expect(CSS).toMatch(new RegExp(`--space-${step}:\\s*${step}px;`));
    }
  });

  it("self-hosts Instrument Serif once, latin woff2 only", () => {
    const fonts = readFileSync(new URL("../src/fonts.css", import.meta.url), "utf8");
    expect(fonts.match(/font-family: "Instrument Serif";/g)?.length ?? 0).toBe(1);
    expect(fonts).toContain("instrument-serif-latin-400-normal.woff2");
    expect(fonts).not.toContain("latin-ext");
    expect(fonts).not.toMatch(/url\(\s*data:/);
    expect(fonts).not.toMatch(/https?:\/\//);
  });

  it("does not reintroduce a cream surface in the shell", () => {
    const start = CSS.indexOf(".product-shell {");
    const end = CSS.indexOf("/* Dashboard content", start);
    const shellBlock = CSS.slice(start, end).toLowerCase();
    for (const cream of ["#f7f6f3", "#fbfaf7", "#f1eee3", "#171a10"]) {
      expect(shellBlock).not.toContain(cream);
    }
  });
});

describe("the Step 14c shell rules", () => {
  const source = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

  it("keeps the status pill tones exact: neutral, teal, amber, red", () => {
    expect(CSS).toMatch(/\.status-pill\.offline\s*{[^}]*color:\s*var\(--muted\)/);
    expect(CSS).toMatch(/\.status-pill\.live\s*{[^}]*color:\s*var\(--teal\)/);
    expect(CSS).toMatch(/\.status-pill\.wrong-network\s*{[^}]*color:\s*var\(--warn\)/);
    expect(CSS).toMatch(/\.status-pill\.mismatch\s*{[^}]*color:\s*var\(--danger\)/);
  });

  it("keeps the footer above a mobile address bar with dvh", () => {
    expect(CSS).toMatch(/\.shell\s*{[^}]*min-height:\s*100dvh/);
    expect(CSS).toMatch(/\.shell-sidebar\s*{[^}]*height:\s*100dvh/);
  });

  it("never lets a page widen the layout viewport", () => {
    for (const page of [".overview-page", ".loans-page", ".requests-page", ".readiness-page"]) {
      const escaped = page.replace(/\./g, "\\.");
      expect(CSS).toMatch(new RegExp(`${escaped}[^{]*\\{[^}]*min-width:\\s*0`));
    }
    // The 720px table scrolls inside its own box instead of moving the shell.
    expect(source("../src/dashboard/ReadinessPage.tsx")).toContain(
      '<div className="table-scroll">',
    );
  });

  it("removes the permanent DIANA TESTNET badge from every page", () => {
    for (const path of [
      "../src/App.tsx",
      "../src/negotiation/BorrowerArea.tsx",
      "../src/negotiation/LenderArea.tsx",
    ]) {
      expect(source(path)).not.toContain("DIANA TESTNET");
    }
  });
});
