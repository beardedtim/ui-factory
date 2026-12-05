# 06: Rename and delete conversations — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, open http://localhost:3000/assistant and ask "search for policy". Click "New conversation" and
   ask "search for report".
   Expected: History lists "search for report" above "search for policy" (`1-two-conversations.png`).
2. Click the pencil next to "search for policy", type "Policy review" and press Enter. Then reload.
   Expected: a "Conversation title" field while renaming (`2a-renaming.png`). After Enter, History shows "Policy
   review", and still does after the reload (`2b-renamed-after-reload.png`).
3. Start renaming "Policy review", type something and press Esc. Start renaming again, clear the field and press
   Enter.
   Expected: the title stays "Policy review" both times (`3-unchanged.png`).
4. While in "search for report", click the trash icon next to "Policy review".
   Expected: a dialog asks "Delete this conversation?" with Cancel and Delete (`4a-confirm-delete.png`). Cancel:
   "Policy review" is still listed. Do it again and click Delete: "Policy review" is gone, and you are still in
   "search for report" (`4b-deleted-other.png`).
5. Delete "search for report" while you are in it, then open its old address.
   Expected: `/assistant`, an empty chat and Workspace, and "No conversations yet" (`5a-deleted-current.png`). The
   old address shows "Conversation not found" (`5b-old-address.png`).
6. Start a new conversation by asking "search for budget". Create `.assistant-fails`, then rename it to "Budget".
   Expected: the title stays "search for budget", with "Couldn't save the change, try again" in History
   (`6-change-failed.png`). Delete the flag. Steps 1-6 are in `1-6-rename-and-delete.webm`.
7. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/06-rename-and-delete-conversations/record.mjs`.
Expected: `1-6-rename-and-delete: as expected`, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step; `task check` passed, with 89 of 89 e2e tests.
