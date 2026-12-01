#!/usr/bin/env node
// Writes apps/web/public/deployment.json from the owner's deploy-panel JSON.
//
// Owner-run and read-only. It performs only JSON-RPC reads (eth_chainId,
// eth_call) and it runs the existing read-only verifier first. If the verifier
// exits non-zero, nothing is written.
//
// Usage (PowerShell):
//   node scripts/write-deployment-config.mjs --input owner-deploy.json
//
// Optional: --rpc <url> (default https://evm-testnet.qore.host)
//           --out <path> (default apps/web/public/deployment.json)
//
// The input is the JSON block copied from the deployment panel:
//   { "chainIds": { "native": ..., "evm": 9800 }, "account": "0x..",
//     "transactions": [...], "deployed": { "testUsd": "0x..", "loanSettlement": "0x.." },
//     "fusd": "0x97143B..." }
//
// It never asks for a key, never signs and never sends. No address is compiled
// into this file beyond the fest fUSD constant already recorded in ADR-0013.

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const requireFromContracts = createRequire(join(repoRoot, "packages", "contracts", "package.json"));
const { decodeAbiParameters, toFunctionSelector } = requireFromContracts("viem");

const EXPECTED_CHAIN_ID = 9800;
const FUSD = "0x97143B771D34ddb9130b807b135Ae675A5a963CA";

const args = process.argv.slice(2);
const readArg = (name, fallback = null) => {
  const index = args.indexOf(name);
  if (index === -1) return fallback;
  const value = args[index + 1];
  if (value === undefined) throw new Error(`${name} needs a value`);
  return value;
};

const isAddress = (value) => typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);

// The deploy panel records the EVM chain id as a hex quantity ("0x2648").
// Accept a plain integer or decimal string too.
const toChainId = (value) => {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === "string") {
    if (/^0x[0-9a-fA-F]+$/.test(value)) {
      const parsed = Number.parseInt(value, 16);
      return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
    }
    if (/^[0-9]+$/.test(value)) {
      const parsed = Number.parseInt(value, 10);
      return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
    }
  }
  return null;
};

// The deploy panel records a block number as a hex quantity ("0xa5fa0c").
// Accept a plain integer too, and refuse anything else rather than guessing.
const toBlockNumber = (value) => {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === "string" && /^0x[0-9a-fA-F]+$/.test(value)) {
    const parsed = Number.parseInt(value, 16);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
};

const inputPath = readArg("--input");
const rpc = readArg("--rpc", "https://evm-testnet.qore.host");
const outPath = readArg("--out", join(repoRoot, "apps", "web", "public", "deployment.json"));

if (inputPath === null) {
  console.error(
    "Usage: node scripts/write-deployment-config.mjs --input <panel-json> [--rpc url] [--out path]",
  );
  process.exit(2);
}

const panel = JSON.parse(readFileSync(resolve(inputPath), "utf8"));
const rawEvmChainId = panel?.chainIds?.evm;
const evmChainId = toChainId(rawEvmChainId);
const account = panel?.account;
const testUsd = panel?.deployed?.testUsd;
const settlement = panel?.deployed?.loanSettlement;

if (evmChainId !== EXPECTED_CHAIN_ID) {
  console.error(
    `Refusing to write: the panel reports EVM chain ${JSON.stringify(rawEvmChainId)}, expected ${EXPECTED_CHAIN_ID}.`,
  );
  process.exit(1);
}
if (!isAddress(account) || !isAddress(testUsd) || !isAddress(settlement)) {
  console.error(
    "Refusing to write: the panel JSON is missing a valid account, testUsd or loanSettlement address.",
  );
  process.exit(1);
}

let id = 0;
const call = async (method, params) => {
  const response = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  const parsed = await response.json();
  if (parsed.error !== undefined) throw new Error(`${method}: ${JSON.stringify(parsed.error)}`);
  return parsed.result;
};

const readMetadata = async (label, address) => {
  const read = async (signature) => {
    const data = await call("eth_call", [
      { to: address, data: toFunctionSelector(signature) },
      "latest",
    ]);
    return decodeAbiParameters(
      [{ type: signature.includes("uint8") ? "uint8" : "string" }],
      data,
    )[0];
  };
  const symbol = await read("function symbol() view returns (string)");
  const decimals = await read("function decimals() view returns (uint8)");
  return { label: String(symbol), address, decimals: Number(decimals), source: label };
};

const main = async () => {
  // 1. Run the existing read-only verifier. Nothing is written unless it passes.
  const verifyOut = join(repoRoot, ".tmp", "phase-11-verify.md");
  const verify = spawnSync(
    process.execPath,
    [
      join(repoRoot, "scripts", "verify-deployment.mjs"),
      "--testusd",
      testUsd,
      "--settlement",
      settlement,
      "--owner",
      account,
      "--rpc",
      rpc,
      "--out",
      verifyOut,
      "--note",
      "run by scripts/write-deployment-config.mjs before writing the web config",
    ],
    { stdio: "inherit", shell: false },
  );
  if (verify.status !== 0) {
    console.error(
      "Refusing to write: the deployment verifier did not pass (exit code " +
        String(verify.status) +
        ").",
    );
    process.exit(1);
  }

  // 2. Read token metadata from the chain. Nothing is guessed.
  const testToken = await readMetadata("TestUSD", testUsd);
  const fusdToken = await readMetadata("fUSD", FUSD);
  if (
    testToken.decimals < 0 ||
    testToken.decimals > 36 ||
    fusdToken.decimals < 0 ||
    fusdToken.decimals > 36
  ) {
    console.error("Refusing to write: a token reported implausible decimals.");
    process.exit(1);
  }

  const blockNumbers = {};
  for (const entry of Array.isArray(panel.transactions) ? panel.transactions : []) {
    if (typeof entry?.step === "string") {
      blockNumbers[entry.step] = entry.blockNumber ?? null;
    }
  }

  const settlementBlock = toBlockNumber(blockNumbers.settlement);
  const config = {
    format: "loanshark-deployment-config-v1",
    chainId: EXPECTED_CHAIN_ID,
    settlement,
    // Discovery starts at the settlement deployment block (ADR-0022). A null
    // value means the dashboard reports UNKNOWN instead of scanning from zero.
    deploymentBlock: settlementBlock,
    tokens: [
      { label: testToken.label, address: testUsd, decimals: testToken.decimals },
      { label: fusdToken.label, address: FUSD, decimals: fusdToken.decimals },
    ],
    blockNumbers,
    writtenFrom: {
      panelAccount: account,
      verifierReport: ".tmp/phase-11-verify.md",
      rpc,
    },
  };

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  console.log(`wrote ${outPath}`);
};

main().catch((error) => {
  console.error(
    `deployment config writer stopped: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
