# 05: The suite runs in parallel — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. Nothing changes in the app, so
there is no recording; the `step-*.txt` files hold the results as verified.

1. `task e2e`.
   Expected: every test passes; the output says "Running N tests using 4 workers" (fewer on a machine with fewer than 4
   cores), and the statistics' total is far below the 174.3s baseline in `../01-suite-statistics/`.
2. Run `task e2e` 5 times in a row.
   Expected: all 5 pass. (`step-2-five-runs.txt`)
3. Make a second worktree (`git worktree add --detach <path> HEAD`, `pnpm install`) and run `task e2e` there and here
   at once.
   Expected: both pass. (`step-3-two-worktrees.txt`)
4. Read `e2e/assistant-conversations.spec.ts`, `e2e/assistant-rename-delete.spec.ts` and
   `e2e/assistant-reopened-timeline.spec.ts`, and `git diff <before 05> -- src`.
   Expected: each test finds its Conversations by the address it made, or by its own titles. None checks the first,
   newest or number of History's entries unless it made them. Ticket 05 changes nothing under `src/`, so the
   Conversation store has no reset or namespace.

## Verified

2026-12-05 on `agentic/fast-e2e` after merging ticket 05:

- Step 1: `task check` passed: "Running 69 tests using 4 workers", 69 passed, total 17.9s (baseline 174.3s, ~10×
  faster).
- Step 2: 5 of 5 passed, in 20.1s, 17.8s, 17.8s, 17.8s and 17.9s.
- Step 3: the second worktree passed 69 of 69 in 20.4s, at the same time as run 1 here (20.1s).
- Step 4: as expected. The only positional checks left count the test's own chat messages or links to its own
  address. `src/` is unchanged since before ticket 05.
