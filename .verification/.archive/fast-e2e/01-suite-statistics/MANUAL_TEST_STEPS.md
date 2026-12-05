# 01: Suite statistics — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. Nothing in the browser changes,
so there is no recording; `step-1-baseline.txt` and `step-3-failing-spec.txt` hold the output as verified.

1. With no other run in this worktree using its ports, run `task e2e`.
   Expected: every test passes, and the output ends with a "Suite statistics" table: Total, Before the first spec,
   each spec file's time slowest first, and the 10 slowest tests with their spec file and time.
2. Record the numbers below as the epic's baseline.
3. In `e2e/not-found.spec.ts`, change `toBe(404)` to `toBe(999)` (locally, do not commit), and run
   `task e2e -- e2e/not-found.spec.ts`.
   Expected: the failure is reported first ("Expected: 999"), then the statistics table, covering only
   `not-found.spec.ts` and its 4 tests; the run fails. Revert with `git checkout e2e/not-found.spec.ts`.

## Baseline (the epic's starting point)

Measured 2026-12-05 on `agentic/fast-e2e` after merging ticket 01, by `task check` (one worker, four `vite dev`
servers): 121 tests passed.

| Measure               | Time   |
| --------------------- | ------ |
| Total                 | 174.3s |
| Before the first spec | 10.0s  |

Slowest spec files: searching-indicator 20.9s, assistant-steps 19.2s, assistant-thinking 18.7s, assistant-rename-delete
11.0s, search 10.9s. Slowest test: assistant-thinking's "think first" streaming slowly, 8.7s. Full table in
`step-1-baseline.txt`. The implementer's earlier run of the same code gave a total of 170.1s.

## Verified

2026-12-05 on `agentic/fast-e2e`: step 1, 121 passed, the table as above; step 3, 1 failed and 3 passed, the failure
printed before the table, which listed only `not-found.spec.ts` (Total 8.3s, Before the first spec 7.4s).
