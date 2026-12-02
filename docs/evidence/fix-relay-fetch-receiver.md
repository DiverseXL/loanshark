# Fix: relay fetches failed in a browser with "Illegal invocation"

Date: 2026-12-02. Local Windows, bash. No deployment, no transaction, no
signature and no key was handled. This is a repair, not a phase, so no new
requirement is claimed in `docs/ACCEPTANCE_MATRIX.md`.

## Symptom

The owner reported, from a browser on the Loans page:

```
RelayUnavailable: binding refused: network error: Failed to execute 'fetch' on 'Window': Illegal invocation
```

## Cause

`packages/relay-client/src/client.ts` stored the global `fetch` on the instance
and called it as a method:

```ts
this.fetchFn = config.fetchFn ?? fetch;
res = await this.fetchFn(`${this.baseUrl}${path}`, init);
```

A method call passes the instance as the receiver. The browser's `fetch` is a
`Window` operation and throws `TypeError: Illegal invocation` when its receiver
is neither `undefined`/`null` nor the global object. Node's `fetch` (undici)
accepts any receiver, so every existing test passed while no browser request
could succeed. The `RelayUnavailable` state is the correct fail-closed response
to that transport failure; the failure itself was the defect.

## Change

```ts
this.fetchFn = (config.fetchFn ?? fetch).bind(globalThis);
```

Only this one call site existed: `this.fetchFn` appears nowhere else in the
repository. `apps/web/src/negotiation/registry.ts` and
`apps/web/src/negotiation/deployment.ts` pass `fetch` as a bare identifier, and
a bare call has an undefined receiver, which the browser accepts, so neither
needed a change.

The injected-`fetchFn` path is unchanged apart from also being bound, which is
inert for the test doubles already in use.

## Regression test

`packages/relay-client/test/relay-client.test.ts`, "calls the default fetch on
the global object, as a browser requires". It replaces `globalThis.fetch` with a
stand-in that throws the browser's `TypeError` unless its receiver is
`globalThis`, constructs a client with no `fetchFn`, and calls `getInbox`.

## Commands run

| Command | Result |
|---|---|
| `npx vitest run test/relay-client.test.ts` (fix in place) | `Test Files 1 passed (1)`, `Tests 6 passed (6)` |
| the same test with the fix reverted to `config.fetchFn ?? fetch` | `Tests 1 failed | 5 skipped (6)`, `expected true, received false` at the `result.ok` assertion, then the file was restored |
| `npx vitest run` in `packages/relay-client` | `Test Files 4 passed (4)`, `Tests 20 passed (20)` |

## What this does not prove

- The fix was not observed in a browser. Chrome is the environment that
  reported the fault and the stand-in reproduces its receiver rule, but no page
  was loaded against a live relay after the change.
- Whether a relay was reachable at all is a separate question; this change only
  makes the request leave the page. A refused connection, a wrong `baseUrl` or a
  CORS rejection still surfaces as `RelayUnavailable` with a different message.
- The unit suite cannot catch this class of defect for a real `fetch` unless the
  stand-in above is present, which is recorded here rather than in the
  limitation list, because the defect is fixed rather than standing.
