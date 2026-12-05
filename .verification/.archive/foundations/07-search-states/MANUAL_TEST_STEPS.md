# 07: Search states — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing).

**Forcing search failures:** while a file named `.search-fails` exists in the repo root, every search fails
(`touch .search-fails`). Delete it (`rm .search-fails`) and searches work again. The flag is checked on every search,
so neither needs a restart. It is git-ignored.

1. Run `task dev` and open http://localhost:3000/search.
   Expected: below the search box, the text "Search the documents", and no results (`1-prompt.png`).
2. Type "zzzz".
   Expected: after a short pause, "No results for "zzzz"" and no results; the address is
   http://localhost:3000/search?q=zzzz (`2-no-results.png`).
3. Clear the box, type "policy", wait for the five results, then clear the box.
   Expected: the results go, "Search the documents" shows again, and the address is
   http://localhost:3000/search, with no `q` (`3-cleared.png`). Steps 1-3 are in `1-3-prompt-no-results-clear.webm`.
4. In another terminal run `touch .search-fails`. Clear the box (if needed) and type "policy".
   Expected: "Search failed, try again" with a Retry button next to it; the box still says "policy" and the address
   is http://localhost:3000/search?q=policy (`4-search-failed.png`).
5. Run `rm .search-fails`, then click Retry (do not reload).
   Expected: the five "policy" results show: Annual Leave Policy, Remote Working Policy, Expenses Policy, Travel
   Guidelines, Data Protection Policy (`5-after-retry.png`). Steps 4-5 are in `4-5-fail-and-retry.webm`.
6. Run `pnpm storybook` and open http://localhost:6006, then widgets → DocumentSearch in the sidebar.
   Expected: a story for each state, each passing its interaction test in the Interactions panel:
   - Asks For A Query When There Is None: "Search the documents".
   - Shows The Results For The Query: the "policy" results.
   - Says When Nothing Matches: "No results for "zzzz"".
   - Says When The Search Failed And Retries It: "Search failed, try again" and a Retry button.
   (Plus Searches For What The User Typed, from 06.) Their hooks data is faked through `withSearch`.

## Re-recording

With nothing listening on port 3100 and no `.search-fails` file, run
`node .verification/foundations/07-search-states/record.mjs`. It starts its own dev server, creates and deletes
`.search-fails` for steps 4-5, checks what each step expects (exact texts, no results, the address, the result
titles after Retry, and that Retry makes exactly one server-function call), and rewrites the screenshots and videos.
Expected: one `<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-04, on `agentic/foundations`: steps 1–5 followed by the orchestrator in a browser, using the
`.search-fails` flag for the failure; step 6 confirmed by the five DocumentSearch stories (prompt, results, no
results, error, typing) passing under `task test`. All expected results seen.
