# 04: The assistant proposes instead of overwriting — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, open http://localhost:3000/assistant and ask "search for policy".
   Expected: the "policy" results, with no notice.
2. Create `.assistant-slow`. Ask "search for report" and, while "Assistant is thinking…" shows, change the Workspace
   box to "audit".
   Expected: the widget keeps "audit" (`No results for "audit"`). When the reply arrives, a notice above the widget
   says `The assistant wants to change this search to "report"`, with Apply and Dismiss (`2-notice.png`).
3. Click Apply, then ask "what am I looking at?".
   Expected: the notice goes, and the widget shows "report" and its results. The reply is
   `You're looking at 5 results for "report".` (`3-applied.png`, `1-3-propose-then-apply.webm`).
4. Reload, then repeat steps 1-2 and click Dismiss. Ask "what am I looking at?".
   Expected: "audit" stays, and the reply is `You're looking at no results for "audit".` (`4-dismissed.png`,
   `4-dismiss.webm`).
5. Reload, then repeat steps 1-2, but collapse the Workspace before the reply arrives.
   Expected: the Workspace toggle shows a blue dot (`5a-dot-on-toggle.png`). Expanding the Workspace shows the
   notice, and the dot goes (`5b-expanded-shows-notice.png`).
6. With the notice showing, ask "hello".
   Expected: the notice goes (`6-new-question-clears-notice.png`, `5-6-collapsed-dot-then-new-question.webm`).
7. Delete `.assistant-slow`. Reload, ask "search for policy", then ask "search for budget" without touching the box.
   Expected: the widget changes to "budget" directly, with no notice (`7-direct-change.png`, `7-direct-change.webm`).
8. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/04-assistant-proposes-changes/record.mjs`. It creates
and deletes `.assistant-slow` itself.
Expected: one `<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step; `task check` passed, with 70 of 70 e2e tests.

## Known limitation, not covered by this ticket

The reviewer found a race. An Edit that has been sent but not yet applied by the API when the assistant's change is
decided can leave the API holding the user's Query while the widget shows the assistant's. Fixing it needs a
contract decision on Edit versions; see the epic's follow-ups.
