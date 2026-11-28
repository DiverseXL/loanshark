# Vendored ascii-sharks

This directory is an unmodified copy of part of the ascii-sharks project. It is
vendored because upstream is not published to a package registry; the reasons and
the rejected alternatives are in `docs/adr/0021-landing-page.md`.

- Source: `https://github.com/stackedlol/ascii-sharks`
- Commit: `fff1af0a4d1ba6315d02982bd904b83ca016a14e`
- Commit date: 2026-11-19
- Commit subject: "Add /light, /dark and /blueprints pages, engine options, Vite config"
- Licence: MIT, `Copyright (c) 2026 drewdi` (`LICENSE`, copied unmodified)
- Fetched: 2026-11-28
- Verified: `git ls-remote https://github.com/stackedlol/ascii-sharks.git HEAD`
  returned `fff1af0a4d1ba6315d02982bd904b83ca016a14e`, and `git rev-parse HEAD`
  inside the checkout returned the same hash before copying.

## Files copied

Only these files were copied. `src/react.tsx` was deliberately not copied; the
web app has its own thin wrapper.

| File | SHA-256 of the copied bytes |
|---|---|
| `src/engine.ts` | `03b41c6d62e9a489fd1d141043f119000cd3041a9cb3c3b529dac1d5f9dd9c56` |
| `src/world.ts` | `b89e22569e0a47beaeffc0346c7fc8a25706079c9a7ac8b50f095195650f324b` |
| `src/renderer.ts` | `ac22a153b5929ac748ad713779f65521848a70ea0b56282be7e8dcfd055e3175` |
| `src/life.ts` | `60515a78b048e35d374de633a2f019475b282cd9f656458b741ebcd4a39c8383` |
| `src/math.ts` | `dfdff9da48780738d58530f04b06a2d9e483f9808eea846d66eff80766cbfb1d` |
| `src/species.ts` | `58a6fcb267fe8a64cf448ed9b0106b7d11be4c0f38f1b242c7ffe1a9d1d01a3e` |
| `src/index.ts` | `33a86cebfd9d6bbbc7b03ea5a2edf96035007fbaa70ed123089321350b079aeb` |
| `LICENSE` | `8098135b35aa26dd5d280246296349199594005f91150e3305d5799309288f84` |

The lines are stored with their upstream line endings (`-text` for this path in
`.gitattributes`), so these hashes describe the checked-out bytes.

## Modifications

No source file was modified. The dark theme background remains upstream `#000`;
the hero canvas sits on the page navy around it, and changing the palette would
have put a second reason for the copy to drift.

One configuration difference, recorded here because it is not a source change:

- `tsconfig.json` sets `noUncheckedIndexedAccess: false` and
  `exactOptionalPropertyTypes: false`. The repository's base config enables both,
  and upstream indexes arrays directly (286 errors, all from those two flags).
  The vendored package therefore compiles under a package-local tsconfig with
  those two checks off. The web app and every package it ships keep both flags
  on. No upstream line was edited to satisfy a compiler.

## Pattern scan

Run 2026-11-28 over `src/` with ripgrep, case-insensitive:

| Pattern | Result |
|---|---|
| `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` | none |
| `eval(`, `new Function` | none |
| `localStorage`, `sessionStorage`, `indexedDB` | none |
| `innerHTML` | none |
| `http://`, `https://` | none |
| `react` | none |

The scan is enforced by `test/vendored.test.ts`, so a later edit that introduces
one of these patterns fails the suite.
