# Hosting readiness: static build, hosted-copy wording, asset paths

Date: 2026-12-01. Local Windows, bash. No deployment was made, nothing was
pushed, no transaction was signed and no key was handled.

## What changed

- `docs/DEPLOYMENT.md`: build commands, the upload folder, hash routing, the
  `deployment.json` requirement and writer script, what a hosted copy can and
  cannot do, the CSP consequences, and the NOT BUILT list for hosting the relay.
- `vercel.json`: framework `null`, frozen-lockfile install, the web build and
  `apps/web/dist` as the output directory, plus three response headers.
- `apps/web/src/dashboard/hosted.ts` and `HostedRelayNotice.tsx`: a pure
  hosted-copy predicate and the plain-language notice.
- `apps/web/src/dashboard/RequestsPage.tsx` and `Overview.tsx`: show the notice
  instead of the generic read error when the relay could not be read and the
  page is not served from `localhost` or `127.0.0.1`.
- `apps/web/test/hosted-relay.test.tsx`: 9 jsdom tests with MOCK state and a
  MOCK `fetch` that throws if called.

The brief for this step described a "current chain-id bug" in
`scripts/write-deployment-config.mjs`. That bug is not current: it was fixed in
Step 14c, where `toChainId` began accepting the panel's `"0x2648"` and
`toBlockNumber` began accepting hex block numbers
(`docs/evidence/phase-14c-result.md`, items 2 and 3). Nothing was changed in
that script here, and the document records the history rather than inventing a
defect.

## Commands run

| Command | Result |
|---|---|
| `pnpm --filter @loanshark/web build` | exit 0, `built in 8.70s`; one Vite chunk-size warning over 500 kB, not a failure |
| `npx vitest run apps/web/test/hosted-relay.test.tsx` | `Test Files 1 passed (1)`, `Tests 9 passed (9)` |
| `pnpm typecheck` | exit 0, every package and `apps/web` |
| `pnpm lint` | exit 0, `Found 106 warnings`, `Found 146 infos` (pre-existing) |
| `pnpm format:check` | exit 0 after formatting the new test file |
| `pnpm --filter @loanshark/web check:bundle` | `bundle check passed`; entry 637,887 bytes against 696,320, all js 778,411 against 921,600 |
| `pnpm docs:check` | `all documented paths exist, every evidence file is listed, every count matches` |

`pnpm test` was not run in full for this step, on the owner's instruction
("skip tests"). The new test file was run on its own, and the suite is unchanged
apart from those 9 additions.

## Production asset paths (task 3)

Inspected the built `apps/web/dist`:

```
apps/web/dist/index.html: src="/assets/index-D9i8D5JZ.js"
apps/web/dist/index.html: href="/assets/index-Bcp_iH9S.css"
apps/web/dist/assets/index-Bcp_iH9S.css: url(/assets/major-mono-display-latin-400-normal-CMD3f48X.woff2)
apps/web/dist/assets/index-Bcp_iH9S.css: url(/assets/instrument-serif-latin-400-normal-DnYpCC2O.woff2)
apps/web/dist/assets/index-Bcp_iH9S.css: url(/assets/jetbrains-mono-latin-400-normal-V6pRDFza.woff2)
apps/web/dist/assets/index-Bcp_iH9S.css: url(/assets/jetbrains-mono-latin-600-normal-C8RAYTDA.woff2)
apps/web/dist/assets/index-D9i8D5JZ.js: "/deployment.json"
```

Four kinds of reference are root-absolute: the script tag, the stylesheet link,
the four font `url()`s in the CSS, and the runtime `fetch("/deployment.json")`.

Consequence: the build works when served at the root of a domain, which is what
Vercel does, and it does not work under a sub-path such as
`https://host/loanshark/`. No fix was made, because no sub-path deployment is
planned and `base` is not currently set in `apps/web/vite.config.ts`. A sub-path
deployment would need Vite's `base` and a matching change to the runtime config
fetch path; both are recorded in `docs/DEPLOYMENT.md`.

## What this does not prove

- No Vercel deployment was made and no Vercel build was run. `vercel.json` uses
  field names from Vercel's `vercel.json` reference read on 2026-12-01; whether
  the build image provides a Node version satisfying `engines.node` (26.13.0) is
  unverified and recorded as an ASSUMPTION in the deployment document.
- The hosted notice was rendered in jsdom, not observed in a browser on a real
  host. The hostname is replaced in the test because jsdom's location is
  read-only; the same predicate reads the real `location.hostname` at runtime.
- The relay is still loopback-only and unhosted. Nothing in this step moved it.
- The three response headers in `vercel.json` were not observed on a response.

No mnemonic, private key, seed phrase or recovery code was read, printed, stored
or requested.
