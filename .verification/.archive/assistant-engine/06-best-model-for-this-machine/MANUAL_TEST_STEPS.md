# 06: The best model for this machine is the default — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task, and for steps 2 and 3 Ollama running at
http://localhost:11434 on the GPU (`nvidia-smi` lists the card, and `ollama ps` says `100% GPU` while a model is
loaded), with the candidates pulled: `gemma4:12b`, `qwen3:14b`, `qwen3.5:9b`, `gpt-oss:20b`, `ministral-3:14b`,
`llama3.1:8b`, `granite3.3:8b`, `mistral-nemo:12b`. A real model's words and timings differ on every run: the steps say
what must show, not exact numbers.

1. Read `.docs/adr/0004-default-model.md`.
   Expected: it names the candidates (and which local tag stands for each), the kept Questions with their rules, the
   results table, the winner, `ministral-3:14b`, and why it won.
2. Run `task compare-models` (about 15 to 20 minutes; `ROUNDS=1 task compare-models -- ministral-3:14b gemma4:12b`
   for a quick look).
   Expected: for each model, a line `== <model>: 100% GPU, context …`, then one line per Question and round saying
   the tools it called, whether the tool and the answer were right, and its timings (what it said when the answer was
   wrong); then two tables shaped like the ADR's: per model, Right tool, Right answer, First words, Streaming, Whole
   Reply; and per Question, right tool and right answer per model. The counts and timings may differ from the ADR's a
   little. Afterwards `ollama ps` lists no model. The run the ADR reports is `comparison-output.txt`; it marks two of
   `gpt-oss:20b`'s follow-up answers WRONG that name the Annual Report 2025 with a narrow no-break space, which the
   scoring now ignores (the ADR counts them right).
3. Run `ollama ps` (no model loaded; `ollama stop <model>` any that is), start the app with
   `ASSISTANT_ENGINE=ollama task dev`, with no `OLLAMA_MODEL` set, open http://localhost:3000/assistant and ask "what
   does our travel policy say?". While or just after it answers, run `ollama ps`.
   Expected: the Reply looks the travel policy up (`Searched for "travel" · 1 document`, or similar) and names the
   Travel Guidelines, with no "Thought" (ministral-3:14b does not think); `ollama ps` names `ministral-3:14b`, at
   100% GPU, and no other model (`3-winner-answers.png`, `3-winner-answers.webm`).
4. Stop the app, run `ollama stop ministral-3:14b`, and run `task check`.
   Expected: passes, with or without Ollama running.

## Re-recording step 3

With Ollama running, no model loaded, nothing on port 3100 and no other dev server of this checkout, run
`node .verification/assistant-engine/06-best-model-for-this-machine/record.mjs`. It starts the app with
`ASSISTANT_ENGINE=ollama` and without `OLLAMA_MODEL`, asks the Question, logs the Reply's Timeline and what Ollama's
`/api/ps` (what `ollama ps` shows) says is loaded, unloads the model, and exits 0 if the loaded model is `ministral-3:14b`.
Expected: `3: ollama ps: ministral-3:14b (100% GPU)`, `3-winner-answers: as expected`, then
`Every step as expected, no console errors`.

## Verified

2026-12-05 on `worktree-agent-a740d420f869aeca0`, after review (the scoring ignores the kind of space between words,
and the ADR counts `gpt-oss:20b`'s two follow-up answers right): `ROUNDS=1 task compare-models -- ministral-3:14b`
printed both tables, 6/6 right tool and 6/6 right answer, first words 0.3 s, 193 chars/s, whole Reply 1.3 s, and left
no model loaded. `record.mjs` passed: one Lookup, `Searched for "travel" · 1 document`, the Reply named the Travel
Guidelines with no "Thought", and `ollama ps` showed only `ministral-3:14b (100% GPU)`. I checked the screenshot.
`task check` passed.

2026-12-05 on `agentic/assistant-engine`, after merging: ADR 0004 names the candidates, Questions, results table,
winner and why; `ROUNDS=1 task compare-models -- ministral-3:14b` printed the same table shape (5/6 right tool, 6/6
right answer, 1.7 s whole Reply) and left no model loaded; `record.mjs` with no `OLLAMA_MODEL` answered with a "travel"
lookup naming the Travel Guidelines while `ollama ps` showed only `ministral-3:14b (100% GPU)`; `task check` passed,
including 120 of 120 e2e tests.
