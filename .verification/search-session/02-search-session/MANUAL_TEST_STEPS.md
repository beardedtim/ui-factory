# 02: Search session — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing).

**Forcing search failures:** while a file named `.search-fails` exists in the repo root, every search fails
(`touch .search-fails`). Delete it (`rm .search-fails`) and searches work again, with no restart.

1. Run `task e2e`.
   Expected: `21 passed`. `e2e/search.spec.ts` and `e2e/manifest.spec.ts` are unchanged since ticket 01
   (`git diff cf7d5ac -- e2e/search.spec.ts e2e/manifest.spec.ts` is empty); `e2e/search-session.spec.ts` is new.
2. Run `task dev`, open http://localhost:3000/search and type "policy".
   Expected: after a short pause, five results — Annual Leave Policy, Remote Working Policy, Expenses Policy, Travel
   Guidelines, Data Protection Policy — each with title, type and snippet (`2-policy-results.png`).
3. Replace it with "POLICY".
   Expected: the same five results (`3-POLICY-results.png`).
4. Replace it with "policy" and look at the address bar, then press Back.
   Expected: http://localhost:3000/search?q=policy (`4-address-bar.png`); Back leaves the Search page.
   Steps 2-4 are in `2-4-type-case-url-back.webm`.
5. Open http://localhost:3000/search?q=policy and reload.
   Expected: the box says "policy" and the five results show (`5-reloaded.png`, `5-reload.webm`).
6. Disable JavaScript and open http://localhost:3000/search?q=report.
   Expected: "report" in the box and the results Annual Report 2025, Quarterly Sales Report, Incident Report:
   Website Outage, Security Awareness Training, Accessibility Statement (`6-no-javascript.png`, `6-no-javascript.webm`).
   Re-enable JavaScript.
7. Open http://localhost:3000/search.
   Expected: "Search the documents" and no results (`7-prompt.png`).
8. Type "zzzz".
   Expected: "No results for "zzzz"" (`8-no-results.png`).
9. Clear the box, type "policy", wait for the results, then clear the box.
   Expected: "Search the documents" again, and the address is http://localhost:3000/search (`9-cleared.png`).
   Steps 7-9 are in `7-9-prompt-no-results-clear.webm`.
10. `touch .search-fails`, clear the box and type "policy".
    Expected: "Search failed, try again" with a Retry button, straight away after the typing pause, well under a
    second and a half (`10-search-failed.png`).
11. Reload http://localhost:3000/search?q=policy with `.search-fails` still there.
    Expected: "Search failed, try again" with Retry, and "policy" in the box (`11-reloaded-failure.png`).
12. `rm .search-fails`, wait a moment, then click Retry.
    Expected: the failure stays until you click Retry; then the five "policy" results show (`12-after-retry.png`).
    Steps 10-12 are in `10-12-fail-reload-retry.webm`.
13. Run `task storybook` and open widgets → DocumentSearch.
    Expected: stories Asks For A Query When There Is None, Shows The Results For The Query, Says When Nothing Matches
    and Says When The Search Failed And Offers Retry (plus Tells The Host The New Query). In Shows The Results For
    The Query, typing "policy" shows Leave Policy and Annual Report; typing "report" shows Annual Report and Sales
    Report (`13-storybook-policy.png`, `13-storybook-report.png`, `13-storybook.webm`).
14. Run `task check`.
    Expected: passes, reporting `Touched layers: app core features hooks widgets`, and runs the end-to-end suite.

## Re-recording

- Steps 2-12: with nothing on port 3100 and no `.search-fails`, run
  `node .verification/search-session/02-search-session/record.mjs`. It starts its own dev server, checks every
  expected result above and rewrites the screenshots and videos. Expected: one `<step>: as expected` line per
  recording, then `Every step as expected, no console errors`, exit 0.
- Step 13: with nothing on port 6106, run `node .verification/search-session/02-search-session/storybook.mjs`.
  Expected: `13-storybook: as expected`, exit 0.

## Verified

2026-12-04, on `agentic/search-session`: every step gave its expected result; `record.mjs` passed three runs in a row.
