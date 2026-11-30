#!/usr/bin/env node
// Checks the built web page against the frozen production policy.
//
// This does not replace the static tests; it inspects what Vite actually emits:
// no remote asset, no inline script and a size budget for the seal-account code.
// Run after `pnpm --filter @loanshark/web build`.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = fileURLToPath(new URL("../apps/web/dist", import.meta.url));
// The JavaScript budget applies to the ENTRY chunk, which every route loads.
// Route modules are async chunks (ADR-0020, Step 11): the loan area is loaded
// only on #/loans, so its weight does not block the landing, setup or
// diagnostics routes. A separate, deliberately generous total cap catches
// runaway growth across all chunks. Measured before the split: a single
// 673,655-byte entry chunk, over the 614,400-byte budget.
// Step 14 raises the entry budget from 600 KiB to 680 KiB, deliberately. The
// dashboard pages are split (Overview, Requests and Readiness are async chunks),
// but the shared dashboard model and the discovery layer load with the app
// because the shell shows the attention count and the loan list seeds from
// discovery. The measured entry chunk is recorded in the Step 14 evidence and
// the change is recorded in ADR-0022.
const BUDGETS = {
  javascriptBytes: 680 * 1024,
  totalJavascriptBytes: 900 * 1024,
  // Step 12a adds the full landing sections and the dashboard shell. The CSS
  // measured 33,252 bytes after that work (was 9,821 bytes at Step 12), so the
  // old 20 KiB cap no longer described the page. Step 14b adds the full sidebar,
  // header, KPI and table rules on top of that and measured 53,979 bytes; the
  // cap is raised to 60 KiB deliberately and recorded in ADR-0022. The intent is
  // still to catch runaway growth, not to force a design below its surfaces.
  cssBytes: 60 * 1024,
  htmlBytes: 4 * 1024,
};

const files = readdirSync(join(DIST, "assets"))
  .filter((name) => name.endsWith(".js") || name.endsWith(".css"))
  .map((name) => ({
    name,
    path: join(DIST, "assets", name),
    bytes: statSync(join(DIST, "assets", name)).size,
  }));
const htmlPath = join(DIST, "index.html");
const html = readFileSync(htmlPath, "utf8");

const sum = (extension) =>
  files
    .filter((file) => file.name.endsWith(extension))
    .reduce((total, file) => total + file.bytes, 0);

const js = sum(".js");
const css = sum(".css");
const htmlBytes = statSync(htmlPath).size;
const problems = [];

// The entry chunk is the one script tag index.html loads.
const entryName =
  /<script[^>]+src="\/assets\/([^"]+\.js)"/.exec(html)?.[1] ?? null;
const entry =
  entryName === null ? null : files.find((file) => file.name === entryName);
const entryBytes = entry?.bytes ?? js;
const asyncJs = js - entryBytes;

if (entryBytes > BUDGETS.javascriptBytes) {
  problems.push(
    `the entry chunk (${entryName ?? "unknown"}) is ${entryBytes} bytes, over the ${BUDGETS.javascriptBytes}-byte budget`,
  );
}
if (js > BUDGETS.totalJavascriptBytes) {
  problems.push(
    `all JavaScript is ${js} bytes, over the ${BUDGETS.totalJavascriptBytes}-byte total cap`,
  );
}
if (css > BUDGETS.cssBytes) {
  problems.push(
    `CSS is ${css} bytes, over the ${BUDGETS.cssBytes}-byte budget`,
  );
}
if (htmlBytes > BUDGETS.htmlBytes) {
  problems.push(
    `index.html is ${htmlBytes} bytes, over the ${BUDGETS.htmlBytes}-byte budget`,
  );
}
if (/<script[^>]+src="https?:/i.test(html))
  problems.push("the built page loads a remote script");
if (/<link[^>]+href="https?:/i.test(html))
  problems.push("the built page loads a remote stylesheet");
if (/\son[a-z]+="/i.test(html))
  problems.push("the built page has an inline event handler");
if (/unsafe-inline|unsafe-eval/.test(html))
  problems.push("the production CSP was relaxed");

// Step 12: the landing and the vendored engine may only name the links the
// credits and the verified explorer home require. The main bundle is excluded
// because React embeds its own error documentation URL.
const ALLOWED_URLS = new Set([
  "https://github.com/stackedlol/ascii-sharks",
  "https://openfontlicense.org",
  "https://explore.qore.network",
]);
for (const name of readdirSync(join(DIST, "assets"))) {
  if (!name.endsWith(".js")) continue;
  if (!/^(Landing-|PrivacyPage-|dist-)/.test(name)) continue;
  const text = readFileSync(join(DIST, "assets", name), "utf8");
  for (const match of text.matchAll(/https?:\/\/[^"'`\s)]+/g)) {
    if (!ALLOWED_URLS.has(match[0])) {
      problems.push(`${name} contains an unexpected external URL: ${match[0]}`);
    }
  }
  if (/\beval\s*\(/.test(text)) problems.push(`${name} contains eval`);
}

if (!/font-src 'self'/.test(html))
  problems.push("the production CSP lost font-src 'self'");
if (/fonts\.googleapis|fonts\.gstatic/.test(html))
  problems.push("the page names a remote font host");
const fontFiles = readdirSync(join(DIST, "assets")).filter((name) =>
  name.endsWith(".woff2"),
);
if (fontFiles.length !== 4) {
  problems.push(`expected 4 emitted woff2 files, found ${fontFiles.length}`);
}
for (const name of fontFiles) {
  const bytes = statSync(join(DIST, "assets", name)).size;
  console.log(`${name}: ${bytes} bytes`);
}

for (const file of files) {
  console.log(`${file.name}: ${file.bytes} bytes`);
}
console.log(`index.html: ${htmlBytes} bytes`);
console.log(
  `entry chunk: ${entryBytes} bytes (${entryName ?? "not identified"}); async chunks: ${asyncJs} bytes; all js: ${js} bytes`,
);
console.log(
  `budgets: entry js ${BUDGETS.javascriptBytes}, total js ${BUDGETS.totalJavascriptBytes}, css ${BUDGETS.cssBytes}, html ${BUDGETS.htmlBytes}`,
);

if (problems.length > 0) {
  for (const problem of problems) console.error(`FAIL: ${problem}`);
  process.exitCode = 1;
} else {
  console.log("bundle check passed");
}
