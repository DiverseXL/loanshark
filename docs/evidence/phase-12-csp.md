# Phase 12 content security policy record

Read 2026-11-28 before any Step 12 edit.

## Before

`apps/web/index.html` already carried `font-src 'self'` from ADR-0012, and no
other place in the repository defines the production policy. The full value:

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src https://api-testnet.qore.host https://evm-testnet.qore.host http://127.0.0.1:8787 http://localhost:8787; object-src 'none'; base-uri 'none'; form-action 'none'
```

## After

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src https://api-testnet.qore.host https://evm-testnet.qore.host http://127.0.0.1:8787 http://localhost:8787; object-src 'none'; base-uri 'none'; form-action 'none'
```

No directive was added, tightened or removed. `font-src` remains exactly
`'self'`; there is no `data:` for fonts and no remote font origin. The task
expected this phase to add the directive; the correct result is that it was
already present, so the change is zero and is recorded here rather than
restated as new work.

`apps/web/vite.config.ts` relaxes `script-src` and `style-src` for the
development server only (`apply: "serve"`), unchanged by this step. It does not
touch `font-src`.

## Enforcement

`apps/web/test/landing-static.test.ts` asserts that the built `index.html`
contains `font-src 'self'`, contains no `'unsafe-eval'` and no remote font host,
and that the three font files exist in `dist/assets`.

## Change after Step 14c (2026-12-01)

Step 14c added `'self'` to `connect-src`. The policy above blocked the
same-origin `fetch("/deployment.json")` in the built app, so the runtime deployment
config never loaded. The current policy is in `apps/web/index.html` and is
asserted by `apps/web/test/hygiene.test.ts`; the blocks above are the Step 12
record and are left as they were written.
