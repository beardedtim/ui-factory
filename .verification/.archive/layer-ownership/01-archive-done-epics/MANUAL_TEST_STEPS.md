# 01: Archive the done epics — manual test steps

Run from the repo root after `pnpm install`. Needs go-task. Nothing in the browser changes, so there is no recording.

1. `ls -a .tickets .verification`
   Expected: each shows `.archive` and `layer-ownership`, and none of foundations, search-session, assistant,
   assistant-engine. (`.verification/layer-ownership` exists once this record is committed.)
2. `ls .tickets/.archive .verification/.archive`
   Expected: assistant, assistant-engine, foundations, search-session in each.
3. Find the move commit with `git log --oneline -- .tickets/.archive | tail -1`, then
   `git show -M --summary <sha> | grep -c 'rename.*(100%)'`.
   Expected: 358, and `git show -M --summary <sha> | grep -E '^ (create|delete|rename)' | grep -vc '(100%)'` prints 0:
   every archived file is a pure rename.
4. `grep -n '\.archive' AGENTS.md .agents/skills/{flesh-it-out,make-it-so,testing}/SKILL.md`
   Expected: each says tickets or verification under `.archive` are history (never implement, re-verify or edit),
   and AGENTS.md, flesh-it-out, make-it-so and testing each say a new epic numbers its tickets from `01` in its own
   folder.
5. `task check`
   Expected: passes, "No layers touched".

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging: steps 1–4 as expected (358 renames at 100%, 0 others);
`task check` passed (37 unit tests, no layers touched). Also fixed after review: the skills' wording, AGENTIC_WORKFLOW.md
pointing at the archive for examples, and ESLint ignoring `.claude/worktrees` (agent worktrees were being linted).
