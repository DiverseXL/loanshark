# ADR-0021: The landing page, the vendored shark engine and the fonts

- Status: Accepted
- Date: 2026-11-28
- Step: 12

## Context

Step 11 left `#/` as a placeholder. The submission needs a landing page that
explains the product in one screen, shows what is private and what is public,
and states honestly what is live. It also needs an identity that is not a
generic hero card, and the page must stay inside the existing content security
policy and bundle budget.

## Decisions

### 1. The hero is a vendored copy of ascii-sharks, not a dependency

The animation is `ascii-sharks` by drewdi, MIT, at
`https://github.com/stackedlol/ascii-sharks`. The pinned commit is
`fff1af0a4d1ba6315d02982bd904b83ca016a14e`, committed 2026-11-19. The full hash
was resolved with `git ls-remote` and confirmed again with `git rev-parse HEAD`
after checking the commit out.

It is vendored because it is not published to a package registry. A git
dependency was considered and rejected: pnpm would fetch an unpinned branch head
unless every consumer pinned it, the repository would gain a second supply chain
for a single hero, and a source archive still has to be reviewed. Writing our own
animation was considered and rejected: the upstream engine already has the
behaviour the page needs (boids, sharks that hunt, pointer flee, off-screen
pause, reduced-motion still frame), and rebuilding it would spend the remaining
schedule on an animation rather than on the loan product.

The copy is unmodified. `packages/ascii-sharks/VENDORED.md` records the commit,
the exact files, their SHA-256 and the one configuration exception. The package
is excluded from Biome so the diff against upstream stays empty; it is checked by
its own typecheck, the licence and a static pattern scan.

### 2. Two self-hosted fonts, no font CDN

- **Major Mono Display 400** for the wordmark and the large headline.
- **JetBrains Mono 400 and 600** for the canvas glyphs, body text and small mono
  text.

Both are SIL OFL-1.1. They are installed from exact-pinned Fontsource packages
and only the latin `woff2` files for those weights are imported, so the build
emits local files and the policy needs no third-party font origin and no
`data:`. `font-display: swap` means the hero text is readable before the face
arrives. No other origin is added.

The CSP already carried `font-src 'self'` from ADR-0012. Step 12 therefore did
not change the policy; the before and after values are recorded in
`docs/evidence/phase-12-csp.md` rather than inventing a change.

### 3. Performance: a separate chunk, lazy, destroyed on route change

The engine and the landing page are separate async chunks. The landing requests
the engine after first paint with `requestIdleCallback` and a `setTimeout`
fallback, so the headline, tagline and buttons are usable while the module is
still loading. The wrapper destroys the engine on unmount and on route change,
so the simulation never runs behind the dashboard. The engine already pauses
when its canvas leaves the viewport. Narrow screens get fewer fish, and the cast
is four sharks rather than the upstream default school.

### 4. Accessibility

- The canvas is `aria-hidden`; it carries no information the text does not.
- The page headline is a real `h1` with the text `loanshark`.
- `prefers-reduced-motion: reduce` gives a settled still frame, built into the
  engine.
- A visible "pause animation" toggle with `aria-pressed` works independently of
  the OS setting, so a user can stop motion without changing system settings.
- Text over the hero sits on a translucent navy scrim; contrast is checked
  against WCAG AA in the owner checklist.
- A skip link goes to the main content, and every interactive element has a
  visible focus outline.

### 5. Honesty rules for the copy

- No claim beyond the evidence. The page says "testnet demo, test tokens, no
  real funds" in the hero and the footer.
- The private-versus-public table is generated from
  `packages/privacy-footprint`; no cell is hand-copied.
- The live status block reads `deployment.json` at runtime. When `settlement` is
  null it says the contracts are not deployed.
- `LANDING_STATUS` is a typed constant. `PROVEN ON DIANA` is refused unless the
  named evidence file exists and is non-blank, and that rule has a test.
- The repository link is rendered only when `VITE_REPO_URL` is set at build
  time. No URL is hard-coded.
- The wordmark is lower-case `loanshark` in Major Mono Display and links to
  `#/` from every route's top bar.

### 6. Amendment 2026-11-28: hero restyle and the light scene

The hero was restyled after owner review. The layout now follows the supplied
Kite reference (paper stage, olive accent, centered pill nav, badge, large
sans-serif headline and two pill actions). The animation uses upstream's light
chat-hero configuration at the same pinned commit (`pages/light.ts`,
`pages/query.ts`): seven sharks, `theme: "light"`, `contain: true` and the
upstream automatic fish population. The navy translucent scrim in decision 4 is
replaced by upstream's paper pool. The four-shark cast in decision 3 is
superseded. The vendored copy remains unmodified; the landing route is paper
while the product routes keep the navy shell. The addendum in
`docs/evidence/phase-12-result.md` records the checks; the visual review is
still owner-supplied and PENDING.

## Consequences

- The repository carries about 2,400 lines of upstream code it did not write.
  That cost is bounded by the pattern scan, the licence record and the fact that
  the files are read-only in practice.
- The vendored `tsconfig.json` turns off `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`, because upstream indexes arrays directly. This
  is a package-local compiler setting, not a source change; the app's own code
  keeps both flags.
- Two font families add four `woff2` files to the build. The sizes are recorded
  in `docs/evidence/phase-12-result.md`.
- If the animation is not wanted later, deleting one lazy import and the hero
  wrapper removes it without touching any loan code.
