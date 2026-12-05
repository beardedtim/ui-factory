# 02: The assistant shows its thinking — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, create `.assistant-slow` in the repo root, open http://localhost:3000/assistant and ask "think
   first".
   Expected: the Reply starts with a "Thinking…" part with a spinner, open, its plain text growing a few words at a
   time: "The user wants me to think before I answer. I should look up the policies first, …"
   (`1a-thinking-open-with-spinner.png`). When the step `Searching for "policy"` starts below it, the thinking part
   reads "Thought" with a chevron pointing right, its text hidden and no spinner (`1b-thought-collapsed-as-step-runs.png`).
   The step turns into `Searched for "policy" · 5 documents`, then "I found 5 documents about "policy"." streams in,
   then a second "Thinking…" part with a spinner, open: "Which of them is closest? …" (`1c-thinking-again.png`). It
   collapses to "Thought" as "The closest is **Annual Leave Policy**." streams in below it. The finished Reply reads,
   top to bottom: Thought, the step, the text, Thought, the text, with no spinner left (`1d-complete.png`,
   `1-thinking-streams-and-collapses.webm`).
2. Click each "Thought" of that Reply.
   Expected: each chevron turns down and its full thinking shows, the first "The user wants me to think before I
   answer. I should look up the policies first, then say which matters most.", the second "Which of them is closest?
   Annual Leave Policy comes first, so I will name that one." (`2a-expanded.png`). Click each again: the thinking
   hides (`2b-collapsed.png`, `2-reading-the-thinking.webm`).
3. With `.assistant-slow` still there, ask "think first" and click Stop while "Thinking…" spins.
   Expected: the Reply is marked "Stopped", its thinking part reads "Thought", with no spinner, and nothing more
   arrives, no step (`3a-stopped.png`). Click "Thought": the thinking that came before Stop shows
   (`3b-stopped-thinking-kept.png`, `3-stopped-while-thinking.webm`).
4. Ask "hello".
   Expected: the Reply "I can search the documents for you. Try "search for policy"." as before, with no thinking part
   (`4-hello-no-thinking.png`, `4-no-thinking.webm`).
5. Delete `.assistant-slow`. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant-engine/02-assistant-shows-its-thinking/record.mjs`. It
creates and deletes the flag files itself.
Expected: for step 1, the Reply's parts as they arrived (Thinking with a spinner; Thought, then a step with a spinner,
which turns into what it found; the text; Thinking again with a spinner; Thought, and the last text growing), one
`<step>: as expected` line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant-engine`, after merging: `record.mjs` passed every step, with no console errors, and
its screenshots show each expected result ("Thinking…" open with a spinner, "Thought" collapsed between a step and
text, expanded thinking, a stopped Reply keeping its thinking with no spinner); `task check` passed, and `task e2e`
passed 114 of 114 tests.
