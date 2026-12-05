# 05: Conversations you can come back to — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev` (a freshly started server) and open http://localhost:3000/assistant.
   Expected: History says "No conversations yet" (`1-empty-history.png`).
2. Ask "search for policy".
   Expected: the address becomes `/assistant/<id>`; History lists "search for policy", marked as the current one
   (`2-first-conversation.png`).
3. Reload.
   Expected: the chat shows the question and its reply, and the Workspace shows "policy" and its 5 results
   (`3-reloaded.png`).
4. Click "New conversation".
   Expected: `/assistant`, an empty chat, a collapsed empty Workspace; History unchanged (`4-new-conversation.png`).
5. Ask "search for report".
   Expected: History shows "search for report" above "search for policy" (`5-newest-first.png`).
6. Click "search for policy" in History, then press Back.
   Expected: the "policy" chat and Workspace at its address (`6a-switched-to-policy.png`); after Back, the "report"
   Conversation (`6b-back-to-report.png`). Steps 1-6 are in `1-6-conversations.webm`.
7. In a new conversation, ask "please tell me everything about the annual leave policy".
   Expected: its History title is cut to 40 characters and ends with "…" (`7-long-title.png`).
8. Open http://localhost:3000/assistant/nope.
   Expected: "Conversation not found" with a "Start a new conversation" link, which goes to `/assistant`
   (`8-not-found.png`).
9. Click the "History" toggle, then click it again.
   Expected: History collapses and the chat widens (`9-history-collapsed.png`); clicking the toggle again brings
   History back.
10. Create `.assistant-fails` and reload `/assistant`.
    Expected: History says "Couldn't load conversations" with Retry (`10a-history-failed.png`). Delete the flag and
    click Retry: the list shows (`10b-after-retry.png`).
11. Restart the dev server and reload a conversation's address.
    Expected: "Conversation not found"; nothing is saved, by design (`11-after-restart.png`).
12. Run `task e2e` and `task check`.
    Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/05-conversations-history/record.mjs`. It starts its own
dev server and restarts it for step 11.
Expected: the long title printed for step 7, one `<step>: as expected` line per recording, then
`Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step; `task check` passed, with 81 of 81 e2e tests.
