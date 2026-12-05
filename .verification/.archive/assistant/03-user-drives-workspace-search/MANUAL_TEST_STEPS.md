# 03: You drive the Workspace search too — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, open http://localhost:3000/assistant and ask "search for policy".
   Expected: the Search widget shows "policy" and its 5 results (`1-policy.png`).
2. Change the Workspace box to "report".
   Expected: after a short pause "Searching…" (to see it for longer, create `.search-slow` first and delete it
   after; `2a-searching.png`), then the "report" results; nothing new appears in the chat (`2b-report.png`).
3. In the network tab, look at the request the edit made.
   Expected: `PUT /api/assistant/workspaces/<id>` with body `{"widget":"search","query":"report"}`, not a question;
   its JSON answer carries the id, the Query and the results.
4. Ask "what am I looking at?".
   Expected: `You're looking at 5 results for "report".` (`4-what-am-i-looking-at.png`).
5. Clear the Workspace box, then ask "what am I looking at?".
   Expected: the widget shows "Search the documents", and the reply is `You're not searching for anything yet.`
   (`5-cleared.png`).
6. Create `.search-fails` and type "report" in the box.
   Expected: "Search failed, try again" with Retry (`6a-failed.png`). Delete `.search-fails` and click Retry: the
   "report" results show (`6b-after-retry.png`). Then ask "search for policy": the widget shows "policy" and its
   results. Steps 1-6 are in `1-6-user-drives-search.webm`.
7. In a new page, before any search, ask "what am I looking at?".
   Expected: `I can search the documents for you. Try "search for policy".` (`nothing-open.webm`).
8. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/03-user-drives-workspace-search/record.mjs`.
Expected: the edit request printed for step 3, one `<step>: as expected` line per recording, then
`Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step; `task check` passed, with 63 of 63 e2e tests.
