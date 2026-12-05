# 01: The assistant shows its steps — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, create `.assistant-slow` in the repo root, open http://localhost:3000/assistant and ask
   "research policy".
   Expected: "Let me look that up." streams in, then below it a step line `Searching for "policy"` with a spinner
   (`1a-searching-with-spinner.png`); about 1.5 seconds later it turns into `Searched for "policy" · 5 documents`,
   with no spinner and a chevron (`1b-searched.png`). Below it a second step `Reading "Annual Leave Policy"` spins,
   then reads `Read "Annual Leave Policy"`, and below that the answer streams in: "I found 5 documents about
   "policy". The closest is **Annual Leave Policy**, which says: …", with "Annual Leave Policy" in bold. Each part
   shows below the one before, in the order it arrived (`1c-complete.png`, `1-step-appears-and-order.webm`).
2. Click `Searched for "policy" · 5 documents`.
   Expected: the chevron turns down and the step lists the same 5 documents `/search?q=policy` finds: Annual Leave
   Policy, Remote Working Policy, Expenses Policy, Travel Guidelines and Data Protection Policy (`2a-expanded.png`).
   Click it again: the list hides (`2b-collapsed.png`, `2-look-inside-a-step.webm`).
3. Ask "research zzzz".
   Expected: one step, `Searched for "zzzz" · no documents`; clicking it shows "Nothing found". The Reply ends "I
   found no documents about "zzzz"." (`3-nothing-found.png`, `3-finds-nothing.webm`).
4. Create `.search-fails` and ask "research policy".
   Expected: the step reads `Search for "policy" failed` in red, with a cross, and cannot be expanded; the Reply still
   finishes, "I could not look up "policy": the search failed.", with no "Stopped", "Response interrupted" or
   "Something went wrong" (`4-step-failed.png`, `4-step-fails.webm`). Delete `.search-fails`.
5. Click "New conversation", ask "search for report", then "research policy".
   Expected: the Workspace opens Search for "report" and the first Reply shows no step; after "research policy" its
   Reply shows its steps, and the Workspace still shows "report", with no Proposal notice
   (`5-workspace-still-report.png`, `5-workspace-left-alone.webm`).
6. With `.assistant-slow` still there, ask "research policy" and click Stop while `Searching for "policy"` spins.
   Expected: the Reply stays as far as it came, "Let me look that up." and the step `Searching for "policy"`, marked
   "Stopped", with no spinner left, and nothing more arrives (`6-stopped.png`, `6-stopped-mid-step.webm`).
7. Delete `.assistant-slow`. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant-engine/01-assistant-shows-its-steps/record.mjs`. It
creates and deletes the flag files itself.
Expected: for step 1, the Reply's parts as they arrived (text, then a step with a spinner, which turns into what it
found, then a second step, then the answer's text growing), one `<step>: as expected` line per recording, then
`Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant-engine`, after merging: `record.mjs` passed every step, with no console errors, and
its screenshots show each expected result (spinner, 5 documents expanded, failed step, Stopped with no spinner);
`task check` passed, and `task e2e` passed 108 of 108 tests.
