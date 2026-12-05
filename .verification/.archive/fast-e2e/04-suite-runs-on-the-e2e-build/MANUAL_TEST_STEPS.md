# 04: The suite runs on the e2e build, on free ports — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. Nothing in the browser changes,
so there is no recording; the `step-*.txt` files hold the output as verified.

1. In `src/pages/NotFoundPage.tsx` change "Page not found" to "Page not here" (locally), then
   `task e2e -- e2e/not-found.spec.ts`.
   Expected: the run builds the app first (its time is inside "Before the first spec"), and the two tests that see
   "Page not found" fail. Revert with `git checkout src/pages/NotFoundPage.tsx`. (`step-1-changed-text.txt`)
2. `task e2e`.
   Expected: every test passes; the statistics' "Before the first spec" includes the build, and page-heavy specs are
   faster than the baseline in `../01-suite-statistics/`.
3. Make a second worktree (`git worktree add --detach <path> HEAD`, `pnpm install` there) and run `task e2e` in both at
   the same moment.
   Expected: both pass. Remove the worktree afterwards (`git worktree remove --force <path>`).
4. While step 3's runs are going, list the listening ports (`ss -ltn`) and compare with before the runs.
   Expected: each run listens on ports it chose itself (three each, plus two while a spec runs the other assistant),
   none in the old fixed 3200–3204, and there is no `e2e/.ports`. (`step-4-ports-during-two-runs.txt`)

## Verified

2026-12-05 on `agentic/fast-e2e` after merging ticket 04:

- Step 1: the e2e build ran, then 2 failed, 2 passed.
- Step 2: `task check` passed, 122 of 122. Total 124.5s against the 174.3s baseline; "Before the first spec" 5.9s
  against 10.0s, build included. For example, assistant.spec.ts fell from 10.5s to about 5.7s and
  assistant-conversations.spec.ts from 9.1s to about 4.1s.
- Step 3: both runs passed 122 of 122 at once, in 125.5s and 126.2s.
- Step 4: six new listening ports during the two runs (35149, 35759, 36931, 38843, 44931, 46155), none in 3200–3204.
