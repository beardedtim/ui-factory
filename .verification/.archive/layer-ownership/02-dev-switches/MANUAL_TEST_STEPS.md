# 02: Dev switches in one commented file — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Open `config/dev.yaml`.
   Expected: `search.fails`, `search.slow`, `assistant.fails`, `assistant.slow` and `assistant.drops`, each `false`, each
   with a comment saying what it does and why to turn it on.
2. `task dev`, set `search.fails: true`, save, search http://localhost:3000/search for "policy".
   Expected: "Search failed, try again" with Retry (`2a-search-failed.png`). Set it back to `false`, press Retry: the
   results (`2b-retry-results.png`, `2-search-fails.webm`).
3. Set `search.slow: true`, search "policy".
   Expected: "Searching…" for about 2 seconds, then the results (`3-searching.png`, `3-search-slow.webm`). Set it back.
4. Set `assistant.fails: true`, ask "hello" on /assistant.
   Expected: "Something went wrong, try again" with Retry (`4a-something-went-wrong.png`); reload: History says
   "Couldn't load conversations" with Retry (`4b-history-fails.png`, `4-assistant-fails.webm`). Set it back.
5. Set `assistant.slow: true`, ask "research policy".
   Expected: the text arrives a few words at a time and each Step spins for about 1.5 seconds (`5a-step-running.png`,
   `5b-complete.png`, `5-assistant-slow.webm`). Set it back.
6. Set `assistant.drops: true`, ask "hello".
   Expected: the Reply stops at "I can search the documents for", marked "Response interrupted", with Retry
   (`6-interrupted.png`, `6-assistant-drops.webm`). Set it back.
7. With every switch off, `touch .search-fails`, search "policy".
   Expected: the results (the old flag file does nothing) (`7-results-despite-search-fails-file.png`). Delete it.
8. Stop the app. Copy `config/dev.yaml` to `config/other.yaml`, set `search.fails: true` there, run
   `DEV_SWITCHES_FILE=config/other.yaml task dev`, search "policy".
   Expected: the failed state (`8a-own-file-fails.png`), though `config/dev.yaml` says off; a plain `task dev` searches
   normally (`8b-default-file-works.png`). Delete `config/other.yaml`.
9. `DEV_SWITCHES_FILE=config/none.yaml task dev` (no such file), ask "hello" and search "policy".
   Expected: the normal Reply and results (`9-missing-file-search-works.png`, `9-missing-file-all-off.webm`).
10. Set `search.fails: true` in `config/dev.yaml`, run `task e2e`.
    Expected: passes; `git diff config/dev.yaml` still shows only your edit. Set it back.

## Re-recording

With nothing on ports 3110–3112, run `node .verification/layer-ownership/02-dev-switches/record.mjs`. It starts three
dev servers, one with its own temporary switches file, one reading `config/dev.yaml`, and one naming a missing file,
and never writes `config/dev.yaml`.
Expected: one `<step>: as expected` line per recording, then
`Every step as expected, no page errors; config/dev.yaml untouched`, exit 0.

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging: step 1 read by hand; `record.mjs` passed steps 2–9 (search.slow
results after 2.6 s), and the screenshots show each expected state; step 10: with `search.fails: true` in
`config/dev.yaml`, `task e2e` passed 120 of 120 and the file kept only that edit.
