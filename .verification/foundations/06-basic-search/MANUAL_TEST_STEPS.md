# 06: Basic search — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing).

The search runs over the 20 fixture documents in `src/features/documents.ts`, matching the query against each
title and snippet, ignoring case.

- "policy" matches, in this order: Annual Leave Policy, Remote Working Policy, Expenses Policy, Travel Guidelines
  (snippet "…the travel policy."), Data Protection Policy. Code of Conduct and Accessibility Statement are of type
  Policy but do not match: the type is not searched.
- "report" matches, in this order: Annual Report 2025, Quarterly Sales Report, Incident Report: Website Outage,
  Security Awareness Training (snippet "…how to report them."), Accessibility Statement (snippet "…how to report a
  problem.").

1. Run `task dev`, open http://localhost:3000/search and type "policy".
   Expected: about a third of a second after you stop typing, the five "policy" documents above show, each as a
   card with its title, its type as a badge (for example "Policy", or "Guide" for Travel Guidelines) and its
   snippet; the first is "Annual Leave Policy", "Policy", "How many days off you get each year and how to book
   them." (`1-policy-results.png`).
2. Clear the box and type "POLICY".
   Expected: the same five documents, in the same order (`2-POLICY-results.png`).
3. Clear the box, type "policy" again and look at the address bar.
   Expected: http://localhost:3000/search?q=policy (`3-address-bar.png`).
4. Reload the page.
   Expected: the box still says "policy" and the same five results are there (`4-after-reload.png`).
   Steps 1-4 are in `1-4-search-as-you-type.webm`.
5. Disable JavaScript (Chrome DevTools: Ctrl-Shift-P, "Disable JavaScript") and open
   http://localhost:3000/search?q=report.
   Expected: the box says "report" and the five "report" documents above are rendered, by the server
   (`5-javascript-disabled.png`, `5-javascript-disabled.webm`, recorded with Playwright's
   `javaScriptEnabled: false`).
6. Run `task check`.
   Expected: it passes, and prints `Touched layers:` followed by app, components, core, features, hooks, pages,
   widgets, then runs each of those layers' checks.

Typing quickly (scenario "Typing quickly"): type "report" quickly on http://localhost:3000/search.
Expected: the results are the five "report" documents, and only one search is made (in DevTools' Network tab, one
`_serverFn` request, for "report") (`typing-quickly.png`, `typing-quickly.webm`).

## Re-recording

With nothing listening on port 3100, run `node .verification/foundations/06-basic-search/record.mjs`. It starts its
own dev server, checks what each step expects (exact result titles, the address, the box's value after reload and
with JavaScript off, exactly one server-function call when typing quickly), and rewrites the screenshots and videos.
Expected: one `<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-04, on `agentic/foundations` (after merging 05): steps 1–6 followed by the orchestrator in a browser
(JavaScript off for step 5); all expected results seen. 05's redirect of `/search?q=policy` still holds.
