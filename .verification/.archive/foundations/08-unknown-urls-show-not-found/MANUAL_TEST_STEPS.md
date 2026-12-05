# 08: Unknown URLs show Page not found — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium
(`pnpm exec playwright install chromium` if it is missing).

1. Run `task dev` and open http://localhost:3000/.
   Expected: the browser tab shows a blue square icon, and the terminal shows no TanStack Router warning about
   `notFoundComponent`.
2. Open http://localhost:3000/no-such-page.
   Expected: the heading "Page not found", the line "There's nothing at this address." and a "Go home" link, under
   the normal header with Search and Assistant in the nav (`2-unknown-address.png`, `.webm`).
3. Run `curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/no-such-page`.
   Expected: prints `404`.
4. Open http://localhost:3000/search/anything.
   Expected: the same "Page not found" page (`4-unknown-under-feature.png`, `.webm`).
5. On http://localhost:3000/no-such-page, click "Go home".
   Expected: the address bar shows http://localhost:3000/ and the home page shows the Search and Assistant cards
   (`5-go-home.png`, `.webm`).

## Re-recording

With nothing listening on port 3100, run
`node .verification/foundations/08-unknown-urls-show-not-found/record.mjs`. It starts its own dev server, checks
steps 2, 4 and 5 and the favicon, fails if the server logs the `notFoundComponent` warning, and rewrites the
screenshots and videos.
Expected: one `<step>: as expected` line per check, then `Every step as expected, no warning, no page errors`,
exit 0.

## Verified

2026-12-04: `record.mjs` passed every check; `curl` showed `404` for `/no-such-page` and `200` for
`/favicon.ico`; a `task dev`-equivalent server log had no `notFoundComponent` warning; `task check` passed.
