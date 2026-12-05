# 01: Ask the assistant — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev` and open http://localhost:3000/assistant.
   Expected: History on the left says "No conversations yet"; the chat has an empty message box with Send disabled;
   the Workspace is collapsed, with a "Workspace" toggle on the right (`1-layout.png`).
2. Click "Workspace".
   Expected: "Nothing in the Workspace yet" beside the chat (`2a-workspace-expanded.png`). Drag the handle between
   them left: the chat narrows and the Workspace widens (`2b-resized.png`). Click "Workspace" again: it collapses
   (`1-2-layout-and-workspace.webm`).
3. Type "hello" and press Enter.
   Expected: "hello" on the right, "Assistant is thinking…" briefly, then on the left
   `I can search the documents for you. Try "search for policy".` (`3-hello.png`).
4. Ask "hi again".
   Expected: both exchanges, in order (`4-hi-again.png`, `3-5-ask-and-network.webm`).
5. Open the network tab and ask again.
   Expected: one `POST /api/assistant/questions` whose response is `text/event-stream` with `message.start`,
   `text.delta` and `message.end` events, as in `.docs/adr/0001-assistant-api.md`.
6. Create `.assistant-fails` in the repo root and ask "hello".
   Expected: "hello" stays, with "Something went wrong, try again" and Retry (`6-failed.png`).
7. Delete `.assistant-fails` and click Retry.
   Expected: the reply shows, and "hello" is there once (`7-after-retry.png`, `6-7-fail-then-retry.webm`).
8. Create `.assistant-slow` and ask "hello".
   Expected: "Assistant is thinking…" for about 3 seconds with Send disabled, then the reply (`8-thinking.png`,
   `8-slow.webm`). Delete `.assistant-slow`.
   Since ticket 07: the flag slows each event by 300 ms instead (about 2 s in all), "Assistant is thinking…" shows
   until the first words arrive, and Stop takes Send's place until the reply is complete.
9. Run `task e2e` and `task check`.
   Expected: both pass.

Since ticket 05, `.assistant-fails` makes History fail too, so in step 6 History also shows its own Retry; use the
one under the chat.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/01-ask-the-assistant/record.mjs`. It starts its own dev
server, creates and deletes the flag files, checks steps 1-8 and rewrites the screenshots and videos.
Expected: one `<step>: as expected` line per recording, the event stream printed for step 5, then
`Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step (the slow reply took 3.4 s); `task check` passed,
with 45 of 45 e2e tests.
2026-12-05 after ticket 07 merged: re-recorded with the script updated for the two changes above; every step passed.
