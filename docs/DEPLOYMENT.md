# Hosting the LOANSHARK app

The app in `apps/web` is a static single-page bundle. It has no server-side
code, no API route of its own and no build-time secret. Any static host can
serve it. The loopback relay is a separate local process and is **not** part of
the deployment (see "What a hosted copy cannot do").

This page is about hosting the app. It is not a claim that a deployment exists:
the owner deploys, and `docs/SUBMISSION.md` tracks the link.

## Build

From the repository root:

```
pnpm install --frozen-lockfile
pnpm build
```

`pnpm build` runs `pnpm -r --if-present build`, which builds the workspace
packages in dependency order and then `apps/web`. It is what CI runs before
`typecheck`, and it is the same command `pnpm typecheck` uses, so there is one
build path.

The narrower form builds only the web app and whatever it needs:

```
pnpm --filter @loanshark/web build
```

That command runs the app's `prebuild`, which builds every workspace package the
app depends on, in dependency order (`pnpm --filter "@loanshark/web^..." build`),
then `tsc -p tsconfig.json --noEmit` and `vite build`. A package added to the
app's dependencies is built automatically; there is no list to keep in sync.

Either way the output is **`apps/web/dist`**. Upload that directory. It contains
`index.html`, `assets/` (hashed JavaScript, CSS and font files) and
`deployment.json` copied from `apps/web/public/`.

The optional size check, which needs a build first:

```
pnpm --filter @loanshark/web check:bundle
```

## Routing: no rewrite rules are needed

Routes are hash-based (`apps/web/src/router.ts`): `#/`, `#/overview`,
`#/loans`, `#/loans/:id`, `#/requests`, `#/setup`, `#/readiness`,
`#/diagnostics`, `#/privacy`. The part after `#` never reaches the server, so
every route is a request for `/index.html` and a static host serves it with no
configuration. No SPA fallback, no catch-all rewrite and no `404.html` are
required. Do not add one: a catch-all rewrite would also rewrite real asset
requests in ways this app does not need.

## `deployment.json` must be right before you build

`apps/web/public/deployment.json` is copied into `apps/web/dist/` by Vite and
read by the app at runtime with `fetch("/deployment.json")`. It is not compiled
into the JavaScript, but it **is** a static file, so the copy inside `dist` is a
snapshot taken at build time. Build with the addresses you intend to publish,
then deploy that `dist`.

The loader (`apps/web/src/negotiation/deployment.ts`) is strict and fails
closed: if `format` is not `loanshark-deployment-config-v1`, or `chainId` is not
an integer, or a token entry is malformed, the app silently falls back to
`NOT_DEPLOYED` and the money and confirmation steps say the contracts are not
live. A typo therefore hides the deployment rather than showing an error, so
check the Readiness page after deploying.

Current fields:

| Field | Meaning |
|---|---|
| `format` | must be exactly `loanshark-deployment-config-v1` |
| `chainId` | integer, 9800 for Diana |
| `settlement` | `LoanSettlement` address, or `null` |
| `deploymentBlock` | integer block the settlement was deployed in; discovery starts here, and `null` makes discovery UNKNOWN rather than scanning from block zero |
| `tokens` | `label`, `address` and `decimals` per token |

### The writer script

`scripts/write-deployment-config.mjs` is owner-run and read-only. It performs
only JSON-RPC reads and refuses to write unless the read-only verifier
(`scripts/verify-deployment.mjs`) passes first:

```
node scripts/write-deployment-config.mjs --input owner-deploy.json
```

The input is the JSON block copied from the owner-run deploy panel: `chainIds`,
`account`, `transactions[]` and `deployed`. Token symbols and decimals are read
from the chain, not typed in. `--rpc` defaults to `https://evm-testnet.qore.host`
and `--out` defaults to `apps/web/public/deployment.json`.

**Chain-id history (the brief for this step called this a current bug; it is
fixed).** Before Step 14c the script compared `chainIds.evm` with the integer
9800 and refused every panel record, because the panel writes the hex quantity
`"0x2648"`. Step 14c added `toChainId`, which accepts a number, a `0x` hex
string or a decimal string, and the same change added `toBlockNumber` for the
hex block numbers that had left `deploymentBlock` null. Both are recorded in
`docs/evidence/phase-14c-result.md` items 2 and 3, and the current
`apps/web/public/deployment.json` was written by this script. The script still
refuses, by design, when the chain id is not 9800, when an address is malformed,
when the verifier does not pass, or when a token reports implausible decimals.

### Manual fallback

If the script cannot run, edit `apps/web/public/deployment.json` by hand before
building. Copy the shape of the existing file and respect the loader's
strictness: a wrong `format`, a non-integer `chainId` or a malformed token entry
makes the app behave as if nothing is deployed. Do not invent an address, and do
not paste a value you have not read from the chain or from the owner's verified
deployment record. The block number is the block the settlement transaction was
mined in; discovery cannot work without it.

## What works on a hosted copy

- The landing page, the privacy reference and the status list.
- Readiness: the read-only deployment checks, from the runtime config above.
- Chain reads against `https://evm-testnet.qore.host` and the REST host
  `https://api-testnet.qore.host`, subject to the caveat below.
- Loan discovery from indexed logs, starting at `deploymentBlock`.
- The money panel, for a visitor whose wallet is on Diana and whose account
  passes the guard. This repository has never sent a transaction; a hosted copy
  changes who can click those buttons, not what they do.

Caveat: the REST host's CORS policy is not known (README limitation 23), and a
browser may refuse those reads on any origin, hosted or local. The app reports
the exact error rather than hiding it.

## What a hosted copy cannot do

**Private messaging is not available.** The relay (`apps/api`) binds to
`127.0.0.1` and is not deployed, so requests, offers and confirmations cannot be
exchanged between two machines on a hosted copy. Only chain data is reachable
there.

The app now says this in plain words rather than showing a generic read error.
When the relay read fails and the page is not served from `localhost` or
`127.0.0.1`, the Requests page and Home show:

> Private messaging is not available on this hosted copy. It runs on a local relay. See the video or run it locally.

The rule lives in `apps/web/src/dashboard/hosted.ts`, the notice in
`apps/web/src/dashboard/HostedRelayNotice.tsx`, and the behaviour is covered by
`apps/web/test/hosted-relay.test.tsx` (jsdom, MOCK state, MOCK fetch; no network
request is made). Nothing is hidden: the same copy still shows chain loans and
discovery, which do not need the relay.

## Content Security Policy

The production policy is a `<meta http-equiv="Content-Security-Policy">` tag in
`apps/web/index.html`, so it ships inside `index.html` on every host:

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
font-src 'self'; connect-src 'self' https://api-testnet.qore.host
https://evm-testnet.qore.host http://127.0.0.1:8787 http://localhost:8787;
object-src 'none'; base-uri 'none'; form-action 'none'
```

Consequences for hosting:

- `script-src 'self'` with no `'unsafe-inline'` and no `'unsafe-eval'` means the
  host must not inject inline scripts or rewrite the HTML. A host that injects a
  script into the page will break it. Plain static file serving is fine.
- `connect-src 'self'` is what lets the page read `/deployment.json` on any
  origin. Without it the app falls back to `NOT_DEPLOYED` (this was a real
  defect, fixed in Step 14c).
- The two loopback relay entries stay in the policy for the local copy. They are
  unreachable from a hosted page and harmless there. If you point the build at a
  different relay with `VITE_RELAY_URL`, you must add that exact origin to
  `connect-src`, because the policy is static and does not follow the variable.
- `frame-ancestors` cannot be set from a meta tag, so it is absent. A host that
  can send response headers should add `X-Frame-Options: DENY` (or
  `frame-ancestors 'none'`). This is a deployment choice, not something the
  repository can enforce; nothing in this repository has verified it on a host.
- A host may add its own response header `Content-Security-Policy`; with the meta
  tag also present, both policies apply and the stricter wins. Keep them
  consistent.

## Vercel

Vercel reads `vercel.json` from the project's **Root Directory**, and
`outputDirectory` is relative to that directory. The same build wiring therefore
exists twice, for the two possible Root Directory settings:

| Root Directory | Config Vercel reads | `outputDirectory` |
| --- | --- | --- |
| repository root | `vercel.json` | `apps/web/dist` |
| `apps/web` | `apps/web/vercel.json` | `dist` |

Both files set `framework: null` ("Other"), the frozen-lockfile install, the web
build command and the three headers:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": null,
  "installCommand": "pnpm install --frozen-lockfile",
  "buildCommand": "pnpm --filter @loanshark/web build",
  "outputDirectory": "dist",
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "Referrer-Policy", "value": "no-referrer" }
      ]
    }
  ]
}
```

The field names and the `framework: null` value are from Vercel's own
`vercel.json` reference. Notes:

- **Match the output path to the Root Directory.** A project whose Root
  Directory is `apps/web` must use `dist`, not `apps/web/dist`: the latter
  resolves to `apps/web/dist` inside the `apps/web` root, a doubled directory,
  and Vercel fails with `STATIC_BUILD_NO_OUT_DIR`. This repository's deployed project uses
  `apps/web`, hence `apps/web/vercel.json`; the root file covers a project rooted
  at the repository.
- The build command works from either directory because pnpm resolves the
  workspace root and runs the script in `apps/web`.
- `framework: null` stops Vercel applying a Vite preset that would expect the
  build output at a root-level `dist`.
- `headers` adds `X-Frame-Options: DENY` for the `frame-ancestors` gap above.
  These three headers are a deployment choice; the repository has not observed
  them on Vercel.
- **ASSUMPTION:** Vercel's build image must provide a Node version satisfying
  `engines.node` (26.13.0) and honour `packageManager` (pnpm 12.21.0) through
  Corepack. This repository has not run a Vercel build, so the available Node
  major is unverified. If the build image rejects the engines pin, that is a
  hosting constraint to resolve, not a reason to change the pin silently.

Vercel serves `/deployment.json` from the output directory like any other static
file. No rewrite, redirect or function is configured, and none is needed because
of the hash routing.

### Uploading elsewhere

Any static file server works: take `apps/web/dist` and serve it at the root of a
domain. Serving it from a **sub-path** (`https://host/loanshark/`) does not work
as built, because the built `index.html` references `/assets/...` with a leading
slash. Vite's `base` would have to be set for that case; it is not set today
(`apps/web/vite.config.ts`), and nothing in this repository claims a sub-path
deployment.

## NOT BUILT: hosting the relay

The relay is local-only by design (ADR-0017). Hosting it is not part of this
step and none of the following exists:

1. **A CORS origin allowlist for the hosted app.** `apps/api` allows the four
   loopback origins this repository serves the app from, `LOOPBACK_APP_ORIGINS`
   in `RelayServer`: `http://localhost:5173` and `http://127.0.0.1:5173` (Vite dev
   server) and `http://localhost:4173` and `http://127.0.0.1:4173` (the `vite
   preview` build the owner checklists use). It also checks `Host`. A hosted copy
   needs its own origin added, server-side.
2. **A non-loopback bind.** `scripts/run-relay.mjs` calls
   `server.listen(port, "127.0.0.1")`. A deployed relay needs a real bind
   address, TLS, and an abuse story for an endpoint that authenticates nobody.
3. **Persistent storage.** Storage is a JSON-lines file
   (`MemoryRelayStorage(file)`) with an in-memory index, or fully in memory
   without `--file`. A hosting filesystem is ephemeral; nothing here handles
   that.
4. **A CSP change.** `connect-src` names only the two loopback origins and
   `'self'`. A hosted relay's origin would have to be added, and the build
   variable `VITE_RELAY_URL` set to match.

Until those exist, the hosted copy is read-only for anything that needs the
relay, and the app says so in the wording recorded above.
