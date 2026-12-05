# 03: A reopened Conversation shows its timeline — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, open http://localhost:3000/assistant, and ask "think first", then "research policy", then "hello",
   each once the one before is complete.
   Expected: the "think first" Reply reads, top to bottom: Thought, `Searched for "policy" · 5 documents`, "I found 5
   documents about "policy".", Thought, "The closest is **Annual Leave Policy**."; the "research policy" Reply: "Let me
   look that up.", `Searched for "policy" · 5 documents`, `Read "Annual Leave Policy"`, then its answer; "hello" just
   its text (`1a-live.png`).
2. Click "New conversation" in History, then the "think first" Conversation.
   Expected: the address is the Conversation's again, and each Reply shows its thinking, steps and text in the same
   order as in step 1. Every "Thought" and every step has its chevron pointing right, its contents hidden; the text
   shows in full; "hello" has no thinking or steps (`1b-reopened-top.png`, `1c-reopened-bottom.png`,
   `1-reopen-from-history.webm`).
3. In the "think first" Reply, click the first "Thought", then `Searched for "policy" · 5 documents`.
   Expected: the thinking "The user wants me to think before I answer. I should look up the policies first, then say
   which matters most." shows, and below the step the five titles Annual Leave Policy, Remote Working Policy, Expenses
   Policy, Travel Guidelines, Data Protection Policy, as when the Reply was live (`2-expanded.png`,
   `2-expand-kept-parts.webm`).
4. Reload the page.
   Expected: the same three Replies as in step 2, everything collapsed again (`3-reloaded.png`, `3-reload.webm`).
5. Click "New conversation", create `.search-fails` in the repo root, ask "research policy", delete `.search-fails`, and
   reload the page.
   Expected: before and after the reload the step reads `Search for "policy" failed` in red with a cross, between "Let
   me look that up." and "I could not look up "policy": the search failed." (`4a-failed-live.png`,
   `4b-failed-after-reload.png`, `4-failed-step-stays-failed.webm`).
6. Click "New conversation", ask "hello", create `.assistant-slow`, ask "think first", and click Stop while "Thinking…"
   spins. Delete `.assistant-slow` and reload the page.
   Expected: before the reload the "think first" Reply is marked "Stopped" (`5a-stopped.png`); after it, the
   Conversation shows only "hello" and its Reply, the stopped Turn gone (`5b-reloaded-stopped-turn-gone.png`,
   `5-stopped-not-kept.webm`).
7. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run
`node .verification/assistant-engine/03-reopened-conversation-shows-its-timeline/record.mjs`. It creates and deletes
the flag files itself.
Expected: each Reply's parts live, reopened from History, and after a reload (all three the same, nothing expanded),
the failed step after a reload (`[Search for "policy" failed, failed]`), and the Conversation after the stopped Turn
(only "hello"), one `<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `worktree-agent-acc5251319abfe0d5`, after the review fixes (the Assistant API keeps Turns with its own
fold): `record.mjs` passed every step, with no console errors; each Reply's parts were the same live, reopened from
History and after a reload, nothing expanded, and its screenshots show each expected result (both "Thought" parts and
every step collapsed, the thinking and five titles once expanded, the failed step in red after a reload, the stopped
Turn gone); `task check` passed, and `task e2e` passed 120 of 120 tests.

2026-12-05 on `agentic/assistant-engine`, after merging: `record.mjs` passed every step with no console errors, and I
checked its screenshots (expanded kept thinking and step, the failed step after a reload, the stopped Turn gone);
`task check` passed, and `task e2e` passed 120 of 120 tests.
