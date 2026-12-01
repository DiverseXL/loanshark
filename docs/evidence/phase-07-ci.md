# CI run 6: diagnosis and local reproduction

Date: 2026-12-01. First run: CI run 6, push to `main` at
`7bcf2ed1a97b04a4c55052390577ce968bcc5d1c`, workflow run 46580302737. Both jobs failed.
Second run: run 46662100554 at `5caab22`. The secret-scan job passed; the typecheck job
failed again on the same class of cause, recorded below. Third run: run 46664475446 at
`801e4e1`. Both jobs passed.

The failure text below is from the run's own step logs, fetched read-only from the
GitHub Actions API with the owner's authenticated `gh` CLI. The log bodies pasted into
the task brief were empty placeholders, so no diagnosis was made from them.

## Job "format, lint, typecheck, test"

Failing step: `pnpm typecheck` (step 10). Steps 1 to 9 passed, including
`pnpm install --frozen-lockfile`, `pnpm verify-env`, `pnpm licence-check`,
`pnpm format:check` and `pnpm lint`. The later steps (`test`, `test-counts`,
`docs:check`) were skipped.

```
packages/dashboard-model typecheck: src/role.ts(7,36): error TS2307: Cannot find module '@loanshark/chain-client' or its corresponding type declarations.
[ELIFECYCLE] Command failed with exit code 2.
Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL
```

Cause: `packages/dashboard-model/src/role.ts` imports `@loanshark/chain-client`, whose
package entry point is `dist/index.d.ts`. A clean checkout has no `dist/`, so the
resolution failed. It passed locally only because a previous build had left `dist/` in
place. Nothing was wrong with the pinned Node 26.13.0, pnpm 12.21.0 or the three action
commits: every one of those steps succeeded on the runner, and each pin was also
resolved read-only (checkout and setup-node are `v4` commit SHAs; pnpm/action-setup's
`f40ffcd` is the annotated `v4` tag object pointing at commit `b906aff`).
`actions/checkout` already uses `fetch-depth: 0` on the secret-scan job, and the run
scanned 134 commits.

First fix attempt: the root `typecheck` script ran `pnpm -r --filter "./packages/*" --if-present build`
first. That was wrong. Run 46662100554 pushed it and the step failed again, on a second
member of the same class:

```
packages/relay-client build: src/client.ts(399,33): error TS2307: Cannot find module '@loanshark/api' or its corresponding type declarations.
packages/relay-client build: src/types.ts(14,8): error TS2307: Cannot find module '@loanshark/api' or its corresponding type declarations.
```

`packages/relay-client` imports `@loanshark/api`, which is an app under `apps/api`, so a
filter limited to `packages/*` never built it. The first attempt's local check had run
`pnpm build` before `pnpm typecheck` in the same clone, so the missing `apps/api/dist`
was already there and the gap was hidden. That is a defect in how the first check was
run, not in the repository: the clean-clone sequence must run `pnpm typecheck` first.

Final fix: the root `typecheck` script runs `pnpm build` first, which builds every
workspace project that has a build script, in pnpm's topological order, so no
cross-project declaration can be missing whatever the dependency direction. This is the
same prerequisite the root `test` script and the `pretypecheck` hooks in `apps/web`
already relied on.

## Job "secret scan"

Failing step: `gitleaks 8.30.1` (step 3), one second after the download:

```
gitleaks.tar.gz: OK
134 commits scanned.
leaks found: 12
Process completed with exit code 1.
```

The download and the integrity check were not at fault: the pinned URL still serves
`gitleaks_8.30.1_linux_x64.tar.gz` and its SHA-256 still matches the published
`551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`. The scanner reported
real findings against its own rules, and all 12 were `generic-api-key` false positives on
public data:

| File | What was matched | Why it is public |
|---|---|---|
| five test files under `apps/web/test/` and `packages/negotiation/test/` | a test-only `0x` ERC-20 address | a 20-byte public address used as a fixture |
| `fixtures/qorex-signarbitrary-coin60.json` and `.meta.json` | the key-type name `eth_secp256k1` | a public key-type label in the recorded QoreX response |
| `docs/evidence/phase-11a-result.md` | the same key-type label | evidence that quotes the fixture |
| `apps/web/src/vault/vault.ts` | `loanshark.vault.v1` | a localStorage key name, not a credential |
| `docs/evidence/phase-08-onboarding-dry-run.md` | a 33-byte secp256k1 public key in base64 | a public key from the account response; the file records that no private key, seed phrase or recovery code is present |

No private key, seed phrase, recovery code, API key or token was found, so nothing was
rotated and no value is reproduced here.

Fix: `.gitleaks.toml` now pairs one exact file path with one literal public value under
`condition = "AND"` and `regexTarget = "line"`. No file, directory, glob or rule is
exempt, so a real credential in an allowlisted file is still reported. Coverage was
checked by committing a synthetic credential into `apps/web/src/vault/vault.ts` in a
throwaway clone: with the new config the scan reported it and exited 1. That probe commit
exists only in the discarded clone and was never pushed.

## Local reproduction

Clean clone of the committed tree, Windows, bash. The first pass below was taken at
`15e2a8a` and is retained as run; the corrected check ran `pnpm typecheck` first, in a
clone with no `dist/` anywhere:

| Command (first in a fresh clone) | Result |
|---|---|
| `pnpm typecheck` | passed, exit 0, then `pnpm test`, `pnpm test-counts`, `pnpm docs:check` and the bundle check all passed |

Ordered table at `15e2a8a`:

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile` | passed, lockfile already up to date, 21.9 s |
| `pnpm build` | passed, `apps/web` built in 12.68 s |
| `pnpm typecheck` | passed for every workspace package and `apps/web` |
| `pnpm test` | passed: 536 vitest (1 skipped) and 72 Hardhat `passing` |
| `pnpm test-counts` | `vitest 536 passed (1 skipped), hardhat 72 passing` |
| `pnpm format:check` | `Checked 245 files. No fixes applied.` |
| `pnpm lint` | exit 0, `Found 106 warnings` and `Found 146 infos` (pre-existing, non-failing) |
| `pnpm licence-check` | `All installed licences are on the reviewed allowlist.` |
| `pnpm docs:check` | `all documented paths exist, every evidence file is listed, every count matches` |
| `pnpm --filter @loanshark/web check:bundle` | `bundle check passed`; entry 637,844 bytes against 696,320, all js 777,580 against 921,600 |
| gitleaks 8.30.1 full history | `no leaks found`, exit 0 |

The scanner was run locally with the Windows release
`gitleaks_8.30.1_windows_x64.zip`, whose SHA-256
`d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e` matches the
published `gitleaks_8.30.1_checksums.txt`. That checksum file is fetched over TLS and was
not anchored to a second, independent source, which is why the workflow pins a literal
SHA-256 rather than relying on it.

## Third run: both jobs green

Run 46664475446 at `801e4e1`, 2026-12-01, from the run's own logs:

- `format, lint, typecheck, test` passed every step, 118 s, including the steps that had
  never run remotely: `pnpm test` (`536 passed (1 skipped)` for vitest and
  `72 passing (72 nodejs)` for Hardhat), `pnpm test-counts`
  (`vitest 536 passed (1 skipped), hardhat 72 passing`) and `pnpm docs:check`
  (`all documented paths exist, every evidence file is listed, every count matches`).
  The counts match the local run exactly.
- `secret scan` passed, 4 s: gitleaks 8.30.1, `138 commits scanned`, `no leaks found`.
- Remaining annotation, not a failure: GitHub warns that `actions/checkout` targets
  Node.js 20 and is being forced onto Node.js 24. The pins were not changed by this work.

## What this does not prove

- Run 46664475446 is green for both jobs, but a green result covers one commit. Any later
  commit is verified only by its own run.
- The `pnpm docs:check` and `pnpm test-counts` steps were skipped in run 6 and first ran
  remotely in run 46664475446, where they passed.
- `pnpm lint` exits 0 while reporting 106 warnings. That is the existing biome
  configuration and was not changed here.
- No mnemonic, private key or seed phrase was read, printed or stored during this work.
