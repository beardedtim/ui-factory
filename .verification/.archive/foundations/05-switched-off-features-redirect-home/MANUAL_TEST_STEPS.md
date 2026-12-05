# 05: Switched-off features redirect home — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing). Stop the dev server (Ctrl-C) before each restart.

1. Run `FEATURES=search task dev` and open http://localhost:3000/assistant.
   Expected: the address bar shows http://localhost:3000/; the nav shows only Search and the page shows only the
   Search card; there is no toast or message (`1-assistant-off-goes-home.png`, `.webm`).
2. Open http://localhost:3000/search.
   Expected: the address bar stays at /search and the Search page opens with the heading "Search"
   (`2-search-opens.png`, `.webm`).
3. Restart with `FEATURES=assistant task dev` and open http://localhost:3000/search?q=policy.
   Expected: the address bar shows http://localhost:3000/ and the page shows only the Assistant card
   (`3-search-off-with-query-goes-home.png`, `.webm`).
4. Restart with `FEATURES=search task dev`, disable JavaScript (Chrome DevTools: Ctrl-Shift-P, "Disable
   JavaScript") and open http://localhost:3000/assistant.
   Expected: the address bar shows http://localhost:3000/ and the page shows only the Search card
   (`4-javascript-disabled.png`, `.webm`, recorded with Playwright's `javaScriptEnabled: false`).
   The redirect comes from the server: `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' http://localhost:3000/assistant`
   prints `307 http://localhost:3000/`.

## Re-recording

With nothing listening on ports 3100-3101, run
`node .verification/foundations/05-switched-off-features-redirect-home/record.mjs`. It starts its own dev servers
(`FEATURES=search`, `FEATURES=assistant`), checks the address and that the page holds only the expected cards with
no alert, status or toast, and rewrites the screenshots and videos.
Expected: one `<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-04: `record.mjs` passed all four steps with no console errors; `curl` against `FEATURES=search` showed
`307` redirecting to `/` for `/assistant` and `200` for `/search`.

## Verified

2026-12-04, on `agentic/foundations`: steps 1–4 followed by the orchestrator (curl for the 307s, a browser with
JavaScript on and off for the address bar and cards); all expected results seen.
