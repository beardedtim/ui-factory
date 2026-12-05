# 03: Searching indicator — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing).

**Flags:** while `.search-slow` exists in the repo root, every search takes 2 seconds; while `.search-fails` exists,
every search fails. Both are read on every search, so creating or deleting them needs no restart.

1. `touch .search-slow`, run `task dev` and open http://localhost:3000/search.
   Expected: "Search the documents" (`1-prompt.png`).
2. Type "policy".
   Expected: "Searching…" replaces the prompt for about 2 seconds (`2-searching-in-place-of-prompt.png`), then the
   five "policy" results show.
3. Change the query to "report", then back to "policy".
   Expected: "Searching…" replaces the "policy" results, with no results under it, for about 2 seconds
   (`3a-searching-in-place-of-policy-results.png`), then the "report" results show. Back on "policy", its results
   show straight away and "Searching…" never shows (`3b-earlier-query-at-once.png`).
   Steps 1-3 are in `1-3-prompt-then-earlier-results.webm`.
4. Type "zzzz", wait for "No results for "zzzz"", then change it to "policy".
   Expected: "Searching…" replaces the no-results message until the results show
   (`4-searching-in-place-of-no-results.png`).
5. Change it to "report" and clear the box while "Searching…" shows.
   Expected: the prompt shows, with no "Searching…", and stays that way (`5-cleared-while-searching.png`).
   Steps 4-5 are in `4-5-no-results-then-clear.webm`.
6. From the "report" results, `touch .search-fails` and change the query to "policy".
   Expected: "Searching…" for about 2 seconds, then "Search failed, try again" with Retry (`6a-failed.png`).
   `rm .search-fails` and click Retry.
   Expected: "Searching…" replaces the failure message (`6b-searching-in-place-of-failure.png`), then the
   "policy" results show. The same holds when the failed Query had cached results: with "report" searched before,
   `touch .search-fails`, change back to "report" (the failure shows), `rm .search-fails` and click Retry, and
   "Searching…" replaces the failure. Both are in `6-fail-then-retry.webm`.
7. Inspect the accessibility tree (or use a screen reader) and search.
   Expected: the main area contains `status: Searching…`. The status element is on the page before the search,
   empty, and its text changes, so screen readers announce it (`7-accessibility.webm`).
8. `rm .search-slow` and search "policy".
   Expected: the results show in well under 2 seconds, with no restart (`8-fast-again.png`, `8-fast-again.webm`).
9. Run `task storybook` and open widgets → DocumentSearch.
   Expected: the stories Says It Is Searching In Place Of Earlier Results and Says It Is Searching In Place Of The
   Prompt, each ending on "Searching…" with no results or prompt beside it
   (`9a-storybook-in-place-of-earlier-results.png`, `9b-storybook-in-place-of-prompt.png`, `9-storybook.webm`).
10. Run `task e2e`.
    Expected: `30 passed`, including `e2e/searching-indicator.spec.ts`. The earlier specs are unchanged
    (`git diff a8e6839 -- e2e/search.spec.ts e2e/manifest.spec.ts e2e/search-session.spec.ts` is empty).
11. Run `task check`.
    Expected: passes, reporting `Touched layers: app core features hooks widgets`, and runs the end-to-end suite.

In every recording of steps 1-8, the script also checks every change on the page: "Searching…" and results are
never on screen together.

## Re-recording

- Steps 1-8: with nothing on port 3100 and no `.search-slow` or `.search-fails`, run
  `node .verification/search-session/03-searching-indicator/record.mjs`. Expected: one `<step>: as expected` line per
  recording, then `Every step as expected, no console errors`, exit 0.
- Step 9: with nothing on port 6106, run `node .verification/search-session/03-searching-indicator/storybook.mjs`.
  Expected: `9-storybook: as expected`, exit 0.

## Verified

2026-12-04, on `agentic/search-session`: every step gave its expected result; `record.mjs` passed three runs in a row.
