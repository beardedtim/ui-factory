# 06: The best model for this machine is the default

**User value:** a developer who turns on the Ollama engine gets the model that works best on this machine, and can
rerun the comparison when models or hardware change.

**Blocked by:** 05-real-model-looks-up-and-shows-searches

## User Stories

**As a** developer, **I want** the default model chosen by a fair comparison on this machine, **so that** the
assistant picks the right tool, answers well and answers quickly.

Scenario: The comparison runs
Given Ollama is running with the candidate models pulled
When the developer runs the comparison
Then each model answers the same kept set of Questions
And a table shows, per model, how often it picked the right tool, how long until its first words, how fast it
streams, and how often its answer was right

Scenario: The winner is the default
Given the comparison is done
When the developer starts the app with the Ollama engine and no model setting
Then the assistant uses the winning model

Scenario: The choice is explained
When a developer reads the decision record for the model
Then it shows the results table, the winner, and why it won

## Manual Test Steps

1. Read the ADR for the model choice → it names the candidates, the Questions, the results table, the winner and why.
2. Run the comparison as its instructions say → it prints a table like the one in the ADR (timings may differ).
3. Start the app with `ASSISTANT_ENGINE=ollama task dev` and no `OLLAMA_MODEL`, ask "what does our travel policy
   say?" → the Reply comes from the winning model (the server log or `ollama ps` names it).
4. Run `task check` → passes.

## Decisions

- Candidates: the models already pulled on this machine (e.g. the Gemma 4 12B, Qwen 3 / 3.5, gpt-oss and Ministral
  tags), plus at most three well-known tool-calling models the implementer suggests; ask the user before pulling any.
- The kept Question set covers: plain chat, a Question that needs a lookup, a request to show a search, "what am I
  looking at?", a follow-up, and a Question that should use no tool at all.
- Scored on: picking the right tool (and only when it should), time to first words, streaming speed, and whether the
  answer is right.
- The comparison is kept so it can be run again, and the winner becomes the default `OLLAMA_MODEL`, replacing
  `gemma4:12b`.
- The results go in a new ADR.
- Check the GPU is in use first: at the time of writing `nvidia-smi` reported "Driver/library version mismatch",
  which leaves Ollama on the CPU only; ask the user to fix it (usually a reboot) before measuring.
