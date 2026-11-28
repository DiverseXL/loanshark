# Phase 12 owner visual checklist

Status: OWNER-SUPPLIED. Every result field below is blank. The assistant did not
open the page in a browser and claims no visual result. Fill this in after
running the steps.

## Run it

```powershell
pnpm --filter @loanshark/web build
pnpm --filter @loanshark/web preview
```

Open `http://localhost:4173/#/`. The hero loads its animation after first paint;
the headline and buttons should be usable before it appears.

## Results

Mark each row `PASS`, `FAIL` or `N/A`, with a one-line note.

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | At 1440 px wide the h1 "loanshark" is readable over the animation and does not overlap a shark for more than a moment | | |
| 2 | At 390 px wide the headline, tagline and both buttons are readable and nothing scrolls sideways | | |
| 3 | The sharks move, and their bodies stay clear of the headline's centre | | |
| 4 | Moving the pointer makes nearby fish flee | | |
| 5 | Scrolling the hero out of view pauses the animation (CPU in DevTools falls to idle) | | |
| 6 | With the OS reduced-motion setting on, the hero shows a still frame on load | | |
| 7 | The "pause animation" / "play animation" toggle changes its label and `aria-pressed`, and pausing stops the motion | | |
| 8 | Keyboard order: skip link, wordmark, nav, hero buttons, pause toggle, then the page sections; every stop has a visible focus outline | | |
| 9 | No console errors or uncaught rejections on load or while toggling | | |
| 10 | The "what is live" block says "contracts: not deployed" when `deployment.json` has a null settlement | | |
| 11 | The private/public table scrolls inside its own box without widening the page | | |
| 12 | Footer shows "Apache-2.0. Testnet demo, test tokens, no real funds. Not financial advice." | | |
| 13 | Credit links open the ascii-sharks repository and the OFL page in a new tab | | |

## Lighthouse (Chrome DevTools, built preview, desktop and mobile)

| Run | Accessibility | Performance | Result | Notes |
|---|---|---|---|---|
| Desktop | | | | |
| Mobile | | | | |

## Environment

| Field | Value |
|---|---|
| Date | |
| Browser and version | |
| OS | |
| Commit tested | |
| Reduced-motion setting used for row 6 | |

Sign-off: the values above are the owner's observations on a real browser.
