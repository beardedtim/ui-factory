# 05: Pages have their own tests — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. The page stories run in a
browser through Vitest; nothing the user sees changes, so there is no recording. `steps-1-3-output.txt` holds the
output of steps 1–3 as verified.

1. `task check:pages` (or `pnpm vitest run src/pages --reporter verbose` for the names).
   Expected: passes, with stories for each page: Home ("A Card For Each Available Feature"), Not found ("Says The Page
   Was Not Found"), Search ("Searches The Documents"), and the Assistant page ("History Collapses To Its Toggle And
   Opens Again", "The Workspace Starts Collapsed", "The Workspace Opens When The Assistant Opens A Widget", "The
   Workspace Toggle Collapses And Expands It").
2. In `src/pages/AssistantPage.tsx`, change `useState([100, 0])` to `useState([60, 40])` (the Workspace starts open),
   run `task check:pages`.
   Expected: fails "The Workspace Starts Collapsed" and "The Workspace Toggle Collapses And Expands It". Revert.
3. Move `src/pages/*.stories.tsx` out of the folder, run `task check:pages`.
   Expected: fails, "No test files found". Move them back.
4. `task check` and `task e2e`
   Expected: both pass, with no Layer check passing for lack of tests (no `--passWithNoTests` in `Taskfile.yml`).

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging with 04, 06 and 07: steps 1–3 as expected; `task check` passed:
every Layer check ran real tests (pages 7, core's contracts 20, fakes 113, …; shared, holding only its README, was
skipped), then the end-to-end suite, 121 of 121.
