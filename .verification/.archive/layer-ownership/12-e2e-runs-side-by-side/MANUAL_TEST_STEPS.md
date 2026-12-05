# 12: The end-to-end suite runs side by side — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. Nothing in the browser changes,
so there is no recording; `steps-1-2-output.txt` and `steps-3-4-output.txt` hold the output as verified.

1. With no `e2e/.ports`, run `task e2e`, and while it runs `ss -ltn | grep ':32'`.
   Expected: its servers listen on 3200–3203 (and 3204 while the other-assistant spec runs); 121 passed.
2. `git worktree add --detach /tmp/e2e-b HEAD && (cd /tmp/e2e-b && pnpm install && echo 3300 > e2e/.ports)`. Run
   `task e2e` here and in `/tmp/e2e-b` at the same time.
   Expected: servers on 3200–3203 and 3300–3303 at once; both pass, with no port in use.
   `git worktree remove --force /tmp/e2e-b`.
3. `grep -rn '32[0-9][0-9]\|33[0-9][0-9]' e2e playwright.config.ts`
   Expected: only the default base, 3200, in `e2e/servers.ts`, and the comments.
4. Read the README's paragraph on `task e2e`.
   Expected: five ports from the base in `e2e/.ports` (3200 if none), so worktrees with different bases run it side
   by side.
5. `task check`
   Expected: passes.

## Verified

2026-12-05 on `agentic/layer-ownership`: step 1, servers on 3200–3203, 121 passed; step 2, both runs at once (3200s
and 3300s listening together), 121 passed each; steps 3–4 as expected; step 5, `task check` passed with the end-to-end
suite 121 of 121, while ticket 08's worktree ran its own suite on 3300 at the same time, also 121 passed.
