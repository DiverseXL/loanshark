# Fix: Vercel built the app but found no output directory

Date: 2026-12-03. Report from the owner's Vercel build log. No Vercel project
setting was read or changed by this session, and the next deployment is not yet
observed. This is a repair, not a phase, so no requirement is claimed in
`docs/ACCEPTANCE_MATRIX.md`.

## Symptom

The Vercel build ran to completion on commit `1756a16`:

```
✓ built in 3.23s
Error: [STATIC_BUILD_NO_OUT_DIR] No Output Directory named "dist" found after the Build completed.
```

The install and build steps both succeeded, so this was a packaging failure, not
a compile failure. `apps/web/dist` was produced by Vite inside the build
container.

## What the log shows

- The install ran with the web app as its working directory: pnpm reported
  `Lockfile at ../../pnpm-lock.yaml` and
  `Virtual store is at: ../../node_modules/.pnpm`. The same command from the
  repository root prints `pnpm-lock.yaml` with no `../../`. The Vercel project's
  **Root Directory is therefore `apps/web`**, not the repository root.
- Vercel looked for an output directory literally named `dist`; it did not use
  the root `vercel.json` value `apps/web/dist`, which is what a project rooted at
  the repository would need.

## Cause

Vercel reads `vercel.json` from the project's Root Directory, and
`outputDirectory` is resolved relative to that directory. The repository only had
a root `vercel.json` with `outputDirectory: "apps/web/dist"`. With the project
rooted at `apps/web`, the effective value was `apps/web/dist` relative to
`apps/web`, a doubled directory that does not exist. The error names the last
segment, `dist`.

## Change

1. Added `apps/web/vercel.json` for a project rooted at `apps/web`. It repeats the
   framework, install command, build command and security headers, and sets
   `outputDirectory: "dist"`.
2. Kept the root `vercel.json` with `outputDirectory: "apps/web/dist"` for a
   project rooted at the repository. Vercel ignores it when the Root Directory is
   `apps/web`.
3. `docs/DEPLOYMENT.md` now states that the output path must match the Root
   Directory and records this failure mode.

## What this does not prove

- The next Vercel deployment has not been observed. The cause is inferred from
  the build log's relative paths and Vercel's documented Root Directory
  behaviour, not from the dashboard settings.
- The `headers` in the new app-level file have not been observed on a response;
  the same three headers were already unverified in the root file.
- If the dashboard's Root Directory is later changed to the repository root, the
  root file applies instead and the output path becomes `apps/web/dist`. The two
  files must not be mixed.
