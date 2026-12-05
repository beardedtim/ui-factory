# 04: Owned areas outside src — manual test steps

Run from the repo root after `pnpm install`. Needs go-task. Nothing in the browser changes, so there is no recording.

`task check` compares the branch against `main`, so steps 1–4 need a branch cut from a `main` that already has this
ticket. Until then, use a scratch clone: `git clone . /tmp/c && cd /tmp/c && git checkout -B main
origin/agentic/layer-ownership && pnpm install`, and make each step's edit on a new branch there.

1. Edit a comment in `.dependency-cruiser.cjs` only, run `task check`.
   Expected: "Touched areas: guard", then every `check:<layer>` whose folder holds more than its README, then the
   end-to-end suite (`step-1-output.txt`).
2. Edit a comment in a core file only (`src/core/search.ts`).
   Expected: every Layer's check, then e2e (`steps-2-5-output.txt`, from `task check --dry`).
3. Edit a comment in a hook only (`src/hooks/useSearch.tsx`).
   Expected: only `check:hooks`, no e2e.
4. Edit a comment in an e2e spec only (`e2e/search.spec.ts`).
   Expected: e2e runs, and no Layer check.
5. Add `import type { Manifest } from '../src/core/manifest'` to an e2e spec, run `task boundaries`.
   Expected: fails with "the end-to-end suite may not import the app: e2e/search.spec.ts → src/core/manifest.ts".
   Revert.
6. `pnpm vitest run check.test.ts boundaries.test.ts`
   Expected: every case passes.

## Verified

2026-12-05 on `agentic/layer-ownership` after merging, in a scratch clone whose `main` was the branch tip: step 1 ran
for real (guard touched, the seven Layer checks, then the end-to-end suite, 121 of 121); step 3 ran for real (only
`check:hooks`); steps 2 and 4 by `task check --dry`, which evaluates the same conditions; step 5 as expected; step 6:
47 tests passed. `src/shared/` holds only its README, so its check is skipped, as intended.
