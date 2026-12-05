# 06: Only the app knows URLs — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. `task dev`, open http://localhost:3000/.
   Expected: the nav's Search and Assistant link to `/search` and `/assistant`, and so do the two cards (`1-home.png`,
   `1-nav-and-cards.webm`).
2. Open /assistant, ask "hello", then click "hello" in History.
   Expected: the address is `/assistant/<its id>`, a UUID (`2-opened-from-history.png`, `2-history-address.webm`).
3. `grep -rn "'/search'\|'/assistant'" src/widgets --include='*.tsx' --include='*.ts' | grep -v stories`
   Expected: nothing. (`task lint` also fails any string starting with `/` in widgets or pages outside stories.)
4. In `src/app/addresses.ts`, change `const search = '/search' satisfies keyof FileRoutesByTo` to
   `const search = '/find'`, and reload /.
   Expected: the nav's and the card's Search links point to `/find` (`steps-3-4-output.txt`). Clicking it shows Not
   found, since the route file still answers at `/search`: moving a page also means renaming its route file, and
   `addresses.test.ts` and the type check say so. Revert.
5. `task check` and `task e2e`
   Expected: both pass.

## Re-recording

With nothing on port 3120, run `node .verification/layer-ownership/06-only-app-knows-urls/record.mjs`.
Expected: `1-nav-and-cards: as expected`, `2-history-address: as expected`, then
`Every step as expected, no page errors`, exit 0.

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging: `record.mjs` passed steps 1–2; step 3 found nothing; step 4
served `href="/find"` twice (nav and card) and `/search` again after reverting; `task check` passed, with the
end-to-end suite 121 of 121.
