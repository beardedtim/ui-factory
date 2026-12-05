# 02: The assistant opens Search in the Workspace — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, open http://localhost:3000/assistant and ask "search for policy".
   Expected: the Workspace expands and shows a Search widget with "policy" in its box and 5 documents, each with a
   title, type and snippet; the reply says `I found 5 documents for "policy".` (`1-search-for-policy.png`).
2. Open http://localhost:3000/search?q=policy in another tab.
   Expected: the same 5 documents, in the same order (`2-search-page-policy.png`, `2-same-as-search-page.webm`).
3. Ask "find report".
   Expected: the same widget now shows "report" and its results; the reply gives the count (`3-find-report.png`).
4. Ask "search for zzzz".
   Expected: `No results for "zzzz"` in the widget, and `I found no documents for "zzzz".` in the chat
   (`4-no-matches.png`).
5. Collapse the Workspace, then expand it.
   Expected: the widget still shows "zzzz" and `No results for "zzzz"` (`5-after-collapse-and-expand.png`).
6. In the network tab, open the response to "search for policy".
   Expected: a `workspace.update` event whose data has `"widget":"search"`, `"query":"policy"` and the results.
   Steps 1 and 3-6 are in `1-6-assistant-searches.webm`.
7. Run `task e2e` and `task check`.
   Expected: both pass; `e2e/assistant-search.spec.ts` covers the unknown widget and unknown event type against a
   fake Assistant API.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/02-assistant-opens-search/record.mjs`.
Expected: one `<step>: as expected` line per recording, the start of the `workspace.update` event for step 6, then
`Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step; `task check` passed, with 56 of 56 e2e tests.
