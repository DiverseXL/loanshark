import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The vendored engine is trusted only as far as this scan can see. It is an
// animation: it has no reason to reach the network, evaluate strings, touch
// storage or write HTML. If a future update needs one of those, the vendoring
// decision has to be made again, not quietly accepted by editing this list.
const FORBIDDEN: Array<{ name: string; pattern: RegExp }> = [
  { name: "fetch", pattern: /\bfetch\s*\(/i },
  { name: "XMLHttpRequest", pattern: /XMLHttpRequest/i },
  { name: "WebSocket", pattern: /\bWebSocket\b/i },
  { name: "sendBeacon", pattern: /sendBeacon/i },
  { name: "eval", pattern: /\beval\s*\(/i },
  { name: "Function constructor", pattern: /new\s+Function\b/i },
  { name: "localStorage", pattern: /localStorage/i },
  { name: "sessionStorage", pattern: /sessionStorage/i },
  { name: "indexedDB", pattern: /indexedDB/i },
  { name: "innerHTML", pattern: /innerHTML/i },
  { name: "external URL", pattern: /https?:\/\//i },
  { name: "React import", pattern: /\bfrom\s+["']react["']/i },
];

const SRC = fileURLToPath(new URL("../src/", import.meta.url));

const sources = readdirSync(SRC)
  .filter((name) => name.endsWith(".ts"))
  .map((name) => ({ name, text: readFileSync(join(SRC, name), "utf8") }));

describe("vendored ascii-sharks", () => {
  it("has the expected source files", () => {
    expect(sources.map((file) => file.name).sort()).toEqual([
      "engine.ts",
      "index.ts",
      "life.ts",
      "math.ts",
      "renderer.ts",
      "species.ts",
      "world.ts",
    ]);
  });

  it("contains no network, eval, storage, HTML or URL pattern", () => {
    for (const file of sources) {
      for (const { name, pattern } of FORBIDDEN) {
        const match = pattern.exec(file.text);
        expect(match === null, `${file.name} contains ${name}: ${match?.[0] ?? ""}`).toBe(true);
      }
    }
  });

  it("keeps the upstream licence with its copyright line", () => {
    const licence = readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
    expect(licence).toContain("MIT License");
    expect(licence).toContain("Copyright (c) 2026 drewdi");
  });
});
