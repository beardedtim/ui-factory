# 01: E2E suite — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing), and nothing listening on ports 3200–3202.

This ticket changes nothing a user sees in the browser, so there is no recording.

1. Run `task e2e`.
   Expected: three dev servers start by themselves, then `17 passed`: 6 in `e2e/manifest.spec.ts` (home and nav,
   switched-off redirects, the Assistant page) and 11 in `e2e/search.spec.ts` (foundations tickets 06 and 07).
2. Run `ls -a | grep search-`.
   Expected: no output; no `.search-fails` is left in the repo root.
3. In `src/widgets/DocumentSearch.tsx`, change "No results for" to "No matches for" and run `task e2e`.
   Expected: `1 failed`, naming `searching "zzzz" shows No results for "zzzz"`. Undo the change.
4. In `src/app/routes/search.tsx`, change the loader's `searchDocuments(deps.q)` to `searchDocuments("")` and run
   `task e2e`.
   Expected: among the failures, `opening /search?q=policy shows "policy" in the box and its results already
   showing` and `with JavaScript disabled › opening /search?q=report shows the matching results`. (Today the
   loader runs every search, so the typing tests fail too.) Undo the change.
5. Append a comment to `src/pages/HomePage.tsx` and run `task check`.
   Expected: `Touched layers: pages`, then `task: [e2e] pnpm e2e` and `17 passed`. Undo it, append a comment to
   `src/core/search.ts` instead and run `task check`.
   Expected: `Touched layers: core`, `check:core` runs, and there is no `[e2e]` line. Undo it.
6. Run `task test`.
   Expected: `Test Files 15 passed`, `Tests 59 passed`, and no Playwright output.

## Verified

2026-12-04, on `agentic/search-session`: every step gave its expected result.
