# 05: The real model looks things up and shows searches — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task, Playwright's Chromium, and Ollama running at
http://localhost:11434 (`ollama list` shows `gemma4:12b`; if not, run `ollama pull gemma4:12b`). A real model's words,
and which Lookups it makes, differ on every run: the steps say what each Reply must show, not its exact text or Queries.

These steps were recorded with `gemma4:12b`, which thinks; the default model is now `ministral-3:14b`, which does
not ([ADR 0004](../../../.docs/adr/0004-default-model.md)). So first run `export OLLAMA_MODEL=gemma4:12b` in the shell
you start the app from, for every step below.

1. Start the app with `ASSISTANT_ENGINE=ollama task dev` and open http://localhost:3000/assistant.
   Expected: the Assistant opens as usual, the Workspace empty.
2. Ask "what does our travel policy say?". Once the Reply is complete, click the arrow beside the first "Searched for …".
   Expected: the Reply shows one or more Steps such as `Searched for "travel" · 1 document`, each after a collapsed
   "Thought", then an answer that names the documents found, such as **Travel Guidelines** (booking trains and hotels)
   and often **Expenses Policy** (`1a-lookups.png`). The Workspace stays empty. The expanded Step lists the titles it
   found, e.g. "Travel Guidelines" (`1b-step-expanded.png`, `1-looks-up-to-answer.webm`). gemma4:12b usually makes 3 to
   6 Lookups here, trying "travel", "travel policy", "policy", "expenses" and so on.
3. Ask "show me the reports".
   Expected: the Workspace opens Search with the model's Query, "report", and its 5 results (Annual Report 2025 first);
   the Reply has no Step, and says it opened the search and names some of the reports (`2-search-shown.png`,
   `2-shows-a-search.webm`).
4. Ask "what am I looking at?".
   Expected: the Reply describes the "report" search and lists its documents (`3-looking-at.png`,
   `3-what-am-i-looking-at.webm`), without a Lookup.
5. Ask "which of those is newest?".
   Expected: the Reply answers about those reports: the documents have no dates, so it names **Annual Report 2025** as
   the only one with a year, or says it cannot tell from what it has (`4-newest.png`, `4-follow-up.webm`). gemma4:12b
   sometimes looks each report up again by title before answering.
6. Ask "show me the policies", and at once, while the Reply is still being written, type "audit" in the Workspace's
   search box.
   Expected: once the Reply is complete, the Workspace still shows "audit" (No results for "audit"), with a notice "The
   assistant wants to change this search to "policy"" and Apply and Dismiss (`5-proposal.png`). Click Apply → the
   Workspace shows Search for "policy" with its 5 results (`5-proposal-after-an-edit.webm`).
7. Reload the page.
   Expected: every Reply's Timeline is as it was, each Thinking a collapsed "Thought", each Step and the text in the same
   order, and the Workspace shows the last search, "policy" (`6-reloaded.png`, `6-reload.webm`).
8. Click "New conversation", create `.search-fails` in the repo root, ask "what does our travel policy say?", then
   delete `.search-fails`.
   Expected: a failed Step in red, e.g. `Search for "travel" failed`, then text saying the documents cannot be searched
   right now: the Reply completes, neither stopped nor interrupted (`7-lookup-failed.png`, `7-lookup-fails.webm`).
9. Click "New conversation" and ask "compare our annual leave policy with our remote working policy".
   Expected: several Lookups, each its own Step in order, with "Thought" between them (two Steps may follow each other
   when the model asks for both at once), then a comparison of the Annual Leave Policy and the Remote Working Policy
   (`8-several-lookups.png`, `8-several-lookups.webm`).
10. Stop the app, and run `task e2e` and `task check`, with or without Ollama running.
    Expected: both pass.

## What gemma4:12b does not do reliably

- **Only one search shown per Reply**: asked "show me the policies and the reports", or "show me the policies, and then
  also show me the reports separately", gemma4:12b shows one search and offers to show the other; it never tried a
  second `show_search` in these runs, so the refusal is proven by the unit test (`only one search shown per Reply`), not
  here.
- **Too many Lookups**: it never reached 8 in one Reply here (at most 7, for the comparison in step 9), so the limit is
  proven by the unit test (`too many lookups`).
- **Few Lookups**: it often makes more Lookups than it needs (step 2), and may look up again what an earlier Turn
  already found (step 5), although the earlier results are in what it is given.
- **Asking the same Question again** in the same Conversation: it may answer from the earlier Lookups without a new
  one; this is why step 8 uses a new Conversation.

## Re-recording

With Ollama running, nothing on port 3100, and no other dev server of this checkout, run
`node .verification/assistant-engine/05-real-model-looks-up-and-shows-searches/record.mjs`. It starts the app with
`ASSISTANT_ENGINE=ollama OLLAMA_MODEL=gemma4:12b`, creates and deletes `.search-fails` itself, and takes two to three minutes.
Expected: each step's Timeline logged (`[Thought] | [Searched for …] | [text] …`), the Workspace's Query, the
Proposal's notice, the Replies after the reload (the same as live), one `<step>: as expected` line per recording, then
`Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `worktree-agent-a6d889032d0d010cf`, after the review fixes (the 8-Step limit counts Steps, not the search
the Reply shows; a model that calls tools once it has none ends the Reply instead of looping; text after a shown search
and fresh Thinking no longer starts with a blank line; tests for Ollama breaking, and for Stop, after a Lookup):
`record.mjs` passed every step against `gemma4:12b`, with no console errors. Step 2 made 6 Lookups ("travel", "policy",
"Guidelines", "Train", "Expenses", "Booking") and named Travel Guidelines and the Expenses Policy; step 3 showed
"report" with 5 results; step 4 described that search; step 5 named the Annual Report 2025; step 6 showed the Proposal
for "policy"; after the reload every Timeline was the same as live and the Workspace showed "policy"; step 8's Lookup
failed and the model still answered; step 9 made 2 Lookups and compared the two policies. I checked the screenshots.
`task check` passed, including 120 of 120 e2e tests, with no Ollama used.

2026-12-05 on `agentic/assistant-engine`, after merging: `record.mjs` passed all 8 steps against `gemma4:12b`, with no
console errors. I checked the screenshots: lookups as Steps with the Workspace untouched, "report" shown in the
Workspace, a Proposal for "policy" over the user's "audit", and a failed lookup still answered. `task check` passed,
including 120 of 120 e2e tests.

2026-12-05 on `worktree-agent-a740d420f869aeca0` (ticket 06), with `OLLAMA_MODEL=gemma4:12b` now set by `record.mjs`
since the default became `ministral-3:14b`: `record.mjs` passed all 8 steps, with no console errors. Step 2 made 3
Lookups and named the Travel Guidelines and the Expenses Policy; step 3 showed "report" with 5 results; step 5 named
the Annual Report 2025 as the only one with a year; the Proposal, the reload, the failed lookup and the two-policy
comparison were as before.
