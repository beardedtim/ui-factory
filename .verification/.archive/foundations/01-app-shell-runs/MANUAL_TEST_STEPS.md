# 01: App shell runs — manual test steps

Run every command from the repo root. Needs Node 24, pnpm 10, go-task, and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing).

1. Run `pnpm install`, then `task dev`, and open http://localhost:3000/.
   Expected: a "UI Factory" header above an empty home page (see `home.png` and `home.webm`).
   To re-record: with `task dev` running, run `node .verification/foundations/01-app-shell-runs/record.mjs`.
   Expected: it prints `Header shown, no console errors` and rewrites `home.png` and `home.webm`.
2. Stop the dev server and run `task test`.
   Expected: the Storybook stories run in headless Chromium; `Test Files 1 passed (1)`, `Tests 1 passed (1)`.
3. In `src/components/AppHeader.stories.tsx`, change `name: 'UI Factory'` to `name: 'Broken'` and run `task test`.
   Expected: the run fails with
   `FAIL |storybook (chromium)| src/components/AppHeader.stories.tsx > Shows The Title` and
   `task: Failed to run task "test": exit status 1`. Revert the change.
4. Run `task lint`.
   Expected: `tsc --noEmit && eslint .` prints no errors and exits 0.
5. Run `ls src`.
   Expected: `app components core features hooks pages widgets`.
6. Run `task --list`.
   Expected: `dev`, `lint` and `test`, each with a description.

## Verified

2026-12-04, on `agentic/foundations`: steps 1–6 followed by the orchestrator; all expected results seen.
