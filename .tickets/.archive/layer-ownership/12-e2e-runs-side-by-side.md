# 12: The end-to-end suite runs side by side

**User value:** a developer or agent in any worktree runs `task e2e` the moment their change is ready, at the same
time as others, with no lock and no waiting for someone else's run to free the ports.

**Blocked by:** 04-owned-areas-outside-src

## User Stories

**As a** developer running several worktrees, **I want** each end-to-end run to use its own ports, **so that** runs
never collide and never queue behind each other.

Scenario: Two runs at once
Given two worktrees of the repo, each after `pnpm install`, one with `e2e/.ports` holding `3300`
When the developer runs `task e2e` in both at the same time
Then both pass, and neither fails for a port in use

Scenario: Each worktree's ports come from its own file
Given `e2e/.ports` holds `3300`
When `task e2e` starts
Then its dev servers listen on 3300–3303, and the stand-in for another assistant on 3304
And no spec or config names a fixed port, other than the default

Scenario: No file means the usual ports
Given there is no `e2e/.ports`
When `task e2e` starts
Then it uses 3200–3204, as before

Scenario: The README says how it works
When the developer reads the README's paragraph on `task e2e`
Then it says the suite uses the five ports from the base in `e2e/.ports` (3200 if absent), so worktrees with
different bases can run it side by side

## Manual Test Steps

1. With no `e2e/.ports`, `task e2e` → passes, its servers on 3200–3204.
2. `git worktree add /tmp/e2e-b HEAD && (cd /tmp/e2e-b && pnpm install && echo 3300 > e2e/.ports)`; run `task e2e`
   here and in `/tmp/e2e-b` at the same time → both pass. `git worktree remove --force /tmp/e2e-b`.
3. `grep -rn '32[0-9][0-9]\|33[0-9][0-9]' e2e playwright.config.ts` → only the default base.
4. Read the README's paragraph on `task e2e` → the base port in `e2e/.ports`, side by side.
5. `task check` → passes.

## Decisions

- The suite picks no ports: it reads one base port from the worktree's gitignored `e2e/.ports` (default 3200) and
  uses it and the next four. Whoever runs the suite writes the file, choosing a free base (an agent checks with `ss`
  first); like the Dev switches file, it is per worktree and never committed.
- Two runs in the same worktree at once are not supported: they share the worktree's `e2e/.dev-switches.yaml`.
- No lock: the make-it-so flow may run the suite in each worktree again once this lands.
