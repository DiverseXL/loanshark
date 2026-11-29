// The landing palette is a requirement, not a preference.
//
// Step 12b moved every landing section to the product shell's navy and teal.
// These checks read apps/web/src/app.css, so they fail if a cream or white
// panel is reintroduced, if body copy drops under 16px, or if a text and
// background pair falls below WCAG AA (4.5:1). The contrast ratio is computed,
// not eyeballed.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROOT = new URL("../../../", import.meta.url);
const CSS = readFileSync(new URL("apps/web/src/app.css", ROOT), "utf8");

const START = "/* ------------------------------------------------- landing theme";
const END = "/* ------------------------------------------------- loans dashboard";

function landingCss(): string {
  const start = CSS.indexOf(START);
  const end = CSS.indexOf(END);
  if (start < 0 || end < 0 || end <= start) {
    throw new Error("the landing theme block was not found in app.css");
  }
  return CSS.slice(start, end);
}

function variables(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of block.matchAll(/--landing-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)) {
    map.set(match[1] ?? "", (match[2] ?? "").toLowerCase());
  }
  return map;
}

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((value >> 16) & 0xff) +
    0.7152 * channel((value >> 8) & 0xff) +
    0.0722 * channel(value & 0xff)
  );
}

function contrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  const high = Math.max(a, b);
  const low = Math.min(a, b);
  return (high + 0.05) / (low + 0.05);
}

function ruleBody(block: string, selector: string): string {
  const start = block.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`rule not found: ${selector}`);
  const end = block.indexOf("}", start);
  return block.slice(start, end);
}

const PALETTE = variables(landingCss());

describe("landing palette", () => {
  it("is the shared navy and teal, not the earlier paper and olive", () => {
    expect(PALETTE.get("bg")).toBe("#090917");
    expect(PALETTE.get("teal")).toBe("#40e0d0");
    expect(PALETTE.get("ink")).toBe("#e8eaf6");
  });

  it("keeps no cream, paper or white surface value in the landing CSS", () => {
    const block = landingCss().toLowerCase();
    for (const light of [
      "#f7f6f3",
      "#fbfaf7",
      "#f1eee3",
      "#eef1e1",
      "#eeece2",
      "#e8ecd5",
      "#f5efdd",
      "#eef2e2",
      "#ffffff",
    ]) {
      expect(block.includes(light), light).toBe(false);
    }
    expect(/\bbackground[^;]*#fff\b/.test(block)).toBe(false);
  });

  it("sets body copy at 16px or larger", () => {
    const block = landingCss();
    for (const selector of [
      ".landing .hero-small",
      ".landing .section-lede",
      ".landing .step p",
      ".landing .privacy-card p",
      ".landing .status-item p",
      ".landing .faq-item p",
      ".landing .built-grid p",
      ".landing .landing-cta p",
      ".landing .landing-footer",
    ]) {
      const body = ruleBody(block, selector);
      const size = /font-size:\s*(\d+(?:\.\d+)?)px;/.exec(body)?.[1];
      expect(size, selector).toBeDefined();
      expect(Number(size), selector).toBeGreaterThanOrEqual(16);
    }
  });
});

describe("landing contrast", () => {
  const PAIRS: ReadonlyArray<readonly [string, string, string]> = [
    ["ink", "bg", "body text on the page"],
    ["soft", "bg", "secondary body text on the page"],
    ["faint", "bg", "muted text on the page"],
    ["teal", "bg", "links and accents on the page"],
    ["ink", "surface", "card and panel text"],
    ["soft", "surface", "card and panel secondary text"],
    ["faint", "surface", "card and panel muted text"],
    ["ink", "surface-2", "raised panel text"],
    ["teal", "surface-2", "links on a raised panel"],
    ["bg", "teal", "primary button label"],
  ];

  for (const [text, background, description] of PAIRS) {
    it(`${description} (${text} on ${background}) passes WCAG AA`, () => {
      const textHex = PALETTE.get(text);
      const backgroundHex = PALETTE.get(background);
      expect(textHex, text).toBeDefined();
      expect(backgroundHex, background).toBeDefined();
      const ratio = contrast(textHex ?? "#000000", backgroundHex ?? "#ffffff");
      expect(ratio, `${text} on ${background} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        4.5,
      );
    });
  }
});
