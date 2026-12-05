# 07: Streaming replies — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, create `.assistant-slow`, open http://localhost:3000/assistant and ask "hello".
   Expected: the reply appears a few words at a time ("I can search " → "I can search the documents for " → …),
   with Stop where Send was (`1a-part-of-reply-with-stop.png`); once complete, Send is back (`1b-complete.png`,
   `1-text-streams-in.webm`).
2. Ask "search for policy".
   Expected: the Workspace shows "policy" and its 5 results while the reply still reads "I found 5 "
   (`2-workspace-before-reply-finishes.png`, `2-workspace-mid-reply.webm`).
3. Ask "hello" and click Stop once some words show.
   Expected: the partial reply stays, marked "Stopped", and does not grow further; Send is back (`3-stopped.png`,
   `3-stop.webm`).
4. Create `.assistant-drops` and ask "hello".
   Expected: "I can search the documents for", marked "Response interrupted", with Retry (`4a-interrupted.png`).
   Delete `.assistant-drops` and click Retry: the full reply, and "hello" is not duplicated (`4b-after-retry.png`,
   `4-dropped-then-retry.webm`).
5. Delete `.assistant-slow` and ask "hello".
   Expected: the reply is complete almost at once (`5-fast-again.webm`).
6. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/07-streaming-replies/record.mjs`. It creates and
deletes the flag files itself.
Expected: the texts the reply showed for step 1, the reply mid-way for step 2, the stopped reply for step 3, the
fast reply's time for step 5, one `<step>: as expected` line per recording, then
`Every step as expected, no console errors`, exit 0.
Since ticket 08 the stopped reply is a markdown paragraph, so step 3 compares its rendered text before and after
the pause.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step (the fast reply took 127 ms); `task check` passed,
with 95 of 95 e2e tests. The recordings of tickets 01-06 were re-run after this merge and still pass (ticket 01's
script updated for the later changes, as its steps note).
