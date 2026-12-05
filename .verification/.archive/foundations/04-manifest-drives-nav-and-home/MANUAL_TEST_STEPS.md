# 04: Manifest drives the nav and home — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing). Stop the dev server (Ctrl-C) before each restart.

The Manifest comes from `src/features/manifest.json` (`["search", "assistant"]`) unless the `FEATURES` env var is
set. The fixture (found next to `src/features/manifest.server.ts`) is read on every request, so renaming it makes
the Manifest fail at once, without a restart.

1. Run `task dev` and open http://localhost:3000/.
   Expected: the header shows "UI Factory" then the links Search and Assistant; below it are two cards, Search and
   Assistant (`1-all-features.png`, `1-all-features.webm`).
2. Click the Search card, go back, then click the Assistant card.
   Expected: http://localhost:3000/search shows the header and nav plus only the heading "Search"
   (`2-search-page.png`); http://localhost:3000/assistant shows only the heading "Assistant"
   (`2-assistant-page.png`). Both in `2-placeholder-pages.webm`.
3. Restart with `FEATURES=search task dev` and open http://localhost:3000/.
   Expected: the nav shows only Search, and there is only one card, Search (`3-search-only.png`,
   `3-search-only.webm`).
4. Restart with `FEATURES= task dev` (empty) and open http://localhost:3000/.
   Expected: the header shows "UI Factory" and no links; the page says "No features are available"
   (`4-no-features.png`, `4-no-features.webm`).
5. Restart with plain `task dev` and open http://localhost:3000/. In another terminal run
   `mv src/features/manifest.json src/features/manifest.json.off`, then reload the page.
   Expected: a full-page "Couldn't load the app" message with a Retry button, and no header or nav
   (`5-manifest-fails.png`).
   Now run `mv src/features/manifest.json.off src/features/manifest.json` and click Retry (do not reload).
   Expected: the header, nav and both cards appear (`5-after-retry.png`). Both halves in `5-manifest-fails.webm`.
6. Disable JavaScript (Chrome DevTools: Ctrl-Shift-P, "Disable JavaScript") and reload http://localhost:3000/.
   Expected: the nav and both cards are still there, rendered by the server (`6-javascript-disabled.png`,
   `6-javascript-disabled.webm`, recorded with Playwright's `javaScriptEnabled: false`).
7. Run `task boundaries`.
   Expected: `✔ no dependency violations found` and exit code 0.

## Re-recording

With nothing listening on ports 3100-3102, run
`node .verification/foundations/04-manifest-drives-nav-and-home/record.mjs`. It starts its own dev servers
(fixture, `FEATURES=search`, `FEATURES=`), checks what each step expects, and rewrites the screenshots and videos.
Expected: one `<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.
Step 5's expected failure logs a 500 and ENOENT route errors; only those console errors are
allowed. It also checks that Retry calls the server function exactly once, and (not recorded) that a client-side
navigation reuses the cached Manifest without calling the server function.

## Verified

2026-12-04, on `agentic/foundations`: steps 1–7 followed by the orchestrator (server HTML via curl for steps 1–4
and 6; step 5 in a browser: failure page, restore fixture, Retry shows the app); all expected results seen.
