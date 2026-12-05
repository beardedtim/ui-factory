# 03: Touched-layer checks — manual test steps

`task check` compares against `main`, so run these steps in a scratch clone where `main` *is* this change; then
"clean main" really is clean. Needs go-task and pnpm. Nothing changes in the browser, so there is no recording. The
automated version of these scenarios is `check.test.ts` (it runs `task check` in a throwaway git repo with a fake
`pnpm`).

Below, `<rev>` is the commit or branch that holds this change (e.g. `worktree-agent-adad35a87cd5b2c57`, or `main`
once merged). Each step lists the lines that matter, in order; Vitest's own output appears between them.

0. Set up the scratch clone:
   ```
   git clone -q /home/mothew/Projects/ui-factory /tmp/ui-check && cd /tmp/ui-check
   git switch -q -C main origin/<rev> && pnpm install
   git status --short
   ```
   Expected: `git status --short` prints nothing.
1. Run `task check`.
   Expected, and exit code 0:
   ```
   task: [lint] pnpm lint
   task: [boundaries] pnpm boundaries
   task: [check] pnpm vitest run --project unit --exclude 'src/**'
    Test Files  2 passed (2)
   No layers touched
   ```
   No `check:<layer>` task runs. (The repo-root tests are `boundaries.test.ts` and `check.test.ts`.)
2. Run `echo 'Touched.' >> src/core/README.md`, then `task check`.
   Expected, and exit code 0 — the same first lines as step 1, then:
   ```
   Touched layers: core
   task: [check:core] pnpm vitest run --project unit --passWithNoTests src/core
   ```
   and no other `check:` task. (Core has no tests yet, so Vitest says `No test files found, exiting with code 0`.)
3. Run `echo 'Touched.' >> src/widgets/README.md`, then `task check`.
   Expected, and exit code 0 — the same first lines as step 1, then:
   ```
   Touched layers: core widgets
   task: [check:core] pnpm vitest run --project unit --passWithNoTests src/core
   task: [check:widgets] pnpm vitest run --project storybook --passWithNoTests src/widgets
   ```
4. Create `src/core/broken.test.ts` containing
   ```ts
   import { expect, it } from 'vitest'

   it('is broken on purpose', () => expect(1).toBe(2))
   ```
   and run `task check`.
   Expected: `Touched layers: core widgets`, then `check:core` runs and reports
   `FAIL  |unit| src/core/broken.test.ts > is broken on purpose`, and the run ends with
   ```
   task: Failed to run task "check": task: Failed to run task "check:core": exit status 1
   ```
   with a non-zero exit code (go-task uses 201).
   Revert everything: `git checkout -- src && rm src/core/broken.test.ts`; `git status --short` prints nothing.
5. Run `task --list`.
   Expected: `* check:                  Say whether a change is OK (lint, boundaries, then each touched layer)`,
   alongside `boundaries`, `dev`, `lint` and `test`, and one task per layer:
   ```
   * check:app:              Check the app layer (its Vitest tests and stories)
   * check:components:       Check the components layer (its Storybook stories)
   * check:core:             Check the core layer (its Vitest tests)
   * check:features:         Check the features layer (its Vitest tests)
   * check:hooks:            Check the hooks layer (its Vitest tests)
   * check:pages:            Check the pages layer (its Vitest tests and stories)
   * check:widgets:          Check the widgets layer (its Storybook stories)
   ```

Clean up: `rm -rf /tmp/ui-check`.

## Verified

2026-12-04, on `agentic/foundations` (scratch clone, `<rev>` = `agentic/foundations`): steps 0–5 followed by the
orchestrator; all expected results seen.
