# Fix: relay requests failed from the preview build with "Failed to fetch"

Date: 2026-12-02. Local Windows, bash. No deployment, no transaction, no
signature and no key was handled. This is a repair, not a phase, so no new
requirement is claimed in `docs/ACCEPTANCE_MATRIX.md`. It follows the previous
repair recorded in `fix-relay-fetch-receiver.md`, which named this failure as the
next one expected once the request actually left the page.

## Symptom

After the receiver fix, the owner reported from a browser on the Loans page:

```
RelayUnavailable: binding refused: network error: Failed to fetch
```

## What was running

| Process | Evidence |
|---|---|
| Relay on `127.0.0.1:8787` | `netstat -ano` showed `TCP 127.0.0.1:8787 ... LISTENING 16900` |
| The web app on `[::1]:4173` | `netstat -ano` showed `TCP [::1]:4173 ... LISTENING 16920`, which is `vite preview`; the dev server's 5173 was not listening |

So the relay was reachable and the failure was not a dead process. `vite
preview` is the serving mode the owner checklists prescribe (`phase-04`,
`phase-06`, `phase-08`, `phase-12` and others), because it is the only way to see
the production CSP.

## Cause

`scripts/run-relay.mjs` passed a CORS allowlist naming only the dev server:

```js
allowedOrigins: ["http://localhost:5173", "http://127.0.0.1:5173"],
```

and `RelayServer`'s own default was the same two origins. A page served by
`vite preview` has the origin `http://localhost:4173`, so every relay request hit
the else branch in `setFixedHeaders`, which answers `403 forbidden` **without**
`Access-Control-Allow-Origin`. The browser then discards the response and
rejects the fetch with `TypeError: Failed to fetch`. `RelayClient.requestJson`
maps a thrown fetch to `{ refusal: "http-error", message: "network error: ..." }`
and the session state becomes `RelayUnavailable`, which is the correct
fail-closed behaviour for a refused transport. The refusing allowlist was the
defect.

The relay looked healthy to a shell because curl does not enforce CORS. Measured
against the live relay before the change:

| Request | Result |
|---|---|
| `curl -H "Origin: http://localhost:5173" http://127.0.0.1:8787/v1/inbox/qor1test` | `HTTP/1.1 400 Bad Request` with `Access-Control-Allow-Origin: http://localhost:5173` (400 because `qor1test` is not a valid address; the origin was accepted) |
| the same with `Origin: http://localhost:4173` | `HTTP/1.1 403 Forbidden`, no CORS header |
| the same with `Origin: http://127.0.0.1:4173` | `HTTP/1.1 403 Forbidden`, no CORS header |

## Change

1. `apps/api/src/server.ts` exports `LOOPBACK_APP_ORIGINS`: `http://localhost:5173`,
   `http://127.0.0.1:5173`, `http://localhost:4173`, `http://127.0.0.1:4173`. It is
   now the `allowedOrigins` default of `RelayServer`.
2. `scripts/run-relay.mjs` imports that constant instead of repeating a literal
   list, so the owner-run relay and the library cannot drift apart again.
3. `docs/DEPLOYMENT.md` states the four origins instead of two.

The `Host` check needed no change: it already accepts any port on `localhost` and
`127.0.0.1`, and a foreign origin is still refused. The production CSP in
`apps/web/index.html` allows `http://127.0.0.1:8787` and `http://localhost:8787`
by origin, not by page port, so it needed no change either.

## Regression test

`apps/api/test/server.test.ts`, "accepts both loopback app origins, dev 5173 and
preview 4173". It requests `/v1/inbox/:address` once per origin in
`LOOPBACK_APP_ORIGINS` and expects `200` with the origin echoed back, then sends
an `OPTIONS` preflight from `http://localhost:4173` and expects `204` with the
same header. The suite's `beforeEach` now configures the server with that same
constant, which is what the owner script passes.

## Commands run

| Command | Result |
|---|---|
| `npx vitest run` in `apps/api` (fix in place) | `Test Files 2 passed (2)`, `Tests 20 passed (20)` |
| the same suite with the two 4173 entries removed from `LOOPBACK_APP_ORIGINS` | `FAIL test/server.test.ts > accepts both loopback app origins, dev 5173 and preview 4173`, `AssertionError: expected 403 to be 204`, `Tests 1 failed | 14 passed (15)`; the file was then restored |
| `pnpm --filter @loanshark/api build` | exit 0 (`tsc -p tsconfig.json`) |
| `PORT=8799 node scripts/run-relay.mjs` then `curl /v1/health` with `Origin: http://localhost:4173` | `HTTP/1.1 200 OK`, `Access-Control-Allow-Origin: http://localhost:4173` |
| the same relay, `Origin: http://localhost:5173` | `HTTP/1.1 200 OK`, `Access-Control-Allow-Origin: http://localhost:5173` |
| the same relay, `Origin: https://evil.example.com` | `403` |
| the running relay on 8787 was restarted from the fixed script, then `curl /v1/health` with `Origin: http://localhost:4173` | `HTTP/1.1 200 OK`, `Access-Control-Allow-Origin: http://localhost:4173` |

The last four rows are the real owner script on a spare port (8799), so they
exercise the shipped configuration rather than a test double. The final row is
the restarted relay on the port the app actually uses.

## Restart of the running relay

The relay listening on `127.0.0.1:8787` had been started before this change
(`node  scripts/run-relay.mjs`, PID 16900), so it still held the old allowlist.
It was stopped and started again from the fixed script (new PID 288). It runs
without `--file`, so storage is in memory; nothing was lost that the bridge had
stored, because every browser request up to this point had been refused by the
origin check before reaching storage.

## What this does not prove

- The fix was not observed in a browser. The evidence above is a unit test and
  curl against the owner script and the restarted relay; no page was loaded from
  `localhost:4173` after the change. The owner must reload the page to use it.
- The restart was performed by this session, not by the owner's own terminal, so
  the relay now lives in this session's background process. If that process is
  stopped, start it again with `node scripts/run-relay.mjs`.
- A page served from any origin other than those four still fails closed, by
  design. A hosted copy cannot reach a loopback relay at all, which is the
  documented behaviour in `docs/DEPLOYMENT.md` and not a fault.
- A 403 from the `Host` check, a down relay and a wrong `VITE_RELAY_URL` all
  still present as `RelayUnavailable`, with different messages. This change only
  removes the origin rejection.
