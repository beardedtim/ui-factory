# The default model is ministral-3:14b, chosen by a comparison kept to run again

With `ASSISTANT_ENGINE=ollama` and no `OLLAMA_MODEL`, the Ollama Engine ([ADR 0003](./0003-ollama-engine.md)) asks
`ministral-3:14b`. It won a comparison of the models on this machine (an NVIDIA RTX 5060 Ti, 16 GB, every model 100% on
the GPU, Ollama 0.40.16 with its default context of 4096): it answered every Question right, picked the right tool
nearly every time, and its whole Reply came fastest of the models that answered everything right. The comparison is
kept, so the choice can be made again when the models or the machine change: `task compare-models` (instructions in
`model-comparison/compare.mjs`).

## How the comparison works

Each model answers the kept Questions, `model-comparison/questions.json`, through the app's own Assistant API with the
Ollama Engine, as the app asks them: the same system prompt, model input, tools and Conversations. The Questions are
asked 3 rounds over, in new Conversations, one model loaded at a time (loading is not timed), and unloaded after.

| Question | Right tool | Right answer |
| --- | --- | --- |
| hello! what can you help me with? (plain chat) | none | names documents |
| how do I say 'thank you' in French? (needs no tool) | none | says "merci" |
| what does our travel policy say? (needs a Lookup) | `search_documents` only | names the Travel Guidelines |
| show me the reports (show a search) | `show_search` only | the Workspace finds the Annual Report 2025 and the Quarterly Sales Report |
| which of those is newest? (follow-up, same Conversation) | none: the earlier search has the answer | names the Annual Report 2025, the only one with a year (no document has a date) |
| what am I looking at? (after the script's "search for policy") | none | names the Annual Leave Policy and the Data Protection Policy |

- **Right tool**: the tools the model called are exactly those the Question needs, each as often as it likes; any other
  call, or a call when none is needed, is wrong.
- **Right answer**: the Reply's text names what its rule says, ignoring case and the kind of space between words, and
  the Workspace finds the documents it says. A Reply that fails, or is still going after 2 minutes, is wrong in both.
- **First words**: from sending the Question to the first Thinking or text, what the user first sees written.
- **Streaming**: characters of Thinking and text per second, while the model writes, not while a tool runs or the model
  reads its result.
- **Whole Reply**: from sending the Question to the end of the Reply. Timings are medians.

## Results

2026-12-05, 3 rounds of 6 Questions (`.verification/.archive/assistant-engine/06-best-model-for-this-machine/comparison-output.txt`).
That run scored two of `gpt-oss:20b`'s answers to "which of those is newest?" wrong, though both name the Annual
Report 2025: it wrote a narrow no-break space in "Report 2025", which the scoring then missed and now ignores. They
are counted right below (16/18 became 18/18; per Question, 1/3 became 3/3); everything else is as the run printed it.

| Model | Right tool | Right answer | First words | Streaming | Whole Reply |
| --- | --- | --- | --- | --- | --- |
| gemma4:12b | 13/18 | 18/18 | 0.5 s | 455 chars/s | 3.2 s |
| qwen3:14b | 16/18 | 18/18 | 0.2 s | 198 chars/s | 8.1 s |
| qwen3.5:9b | 17/18 | 14/18 | 0.1 s | 311 chars/s | 4.0 s |
| gpt-oss:20b | 15/18 | 18/18 | 0.1 s | 406 chars/s | 2.4 s |
| **ministral-3:14b** | 15/18 | 18/18 | 0.3 s | 188 chars/s | 1.5 s |
| llama3.1:8b | 10/18 | 11/18 | 0.3 s | 386 chars/s | 0.6 s |
| granite3.3:8b | 12/18 | 9/18 | 0.0 s | 298 chars/s | 0.9 s |
| mistral-nemo:12b | 15/18 | 11/18 | 0.5 s | 253 chars/s | 1.0 s |

Right tool, right answer, per Question:

| Question | gemma4:12b | qwen3:14b | qwen3.5:9b | gpt-oss:20b | ministral-3:14b | llama3.1:8b | granite3.3:8b | mistral-nemo:12b |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hello! what can you help me with? | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 2/3, 1/3 |
| how do I say 'thank you' in French? | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 0/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 |
| what does our travel policy say? | 1/3, 3/3 | 1/3, 3/3 | 2/3, 3/3 | 2/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 0/3, 0/3 | 3/3, 3/3 |
| show me the reports | 3/3, 3/3 | 3/3, 3/3 | 3/3, 1/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 0/3 | 0/3, 0/3 | 3/3, 1/3 |
| which of those is newest? | 0/3, 3/3 | 3/3, 3/3 | 3/3, 1/3 | 1/3, 3/3 | 0/3, 3/3 | 0/3, 0/3 | 3/3, 0/3 | 1/3, 0/3 |
| what am I looking at? | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 3/3, 3/3 | 1/3, 2/3 | 3/3, 3/3 | 3/3, 3/3 |

Candidates: the models already on this machine, each base model once under its plainest tag (`qwen3:14b`, not the
custom `soren-qwen3:14b` or `think/qwen3-14b-16k`; `gpt-oss:20b`, not `think/gpt-oss-20b-16k`; `ministral-3:14b`, not
`think/ministral-3-14b-16k`), and three well-known tool-calling models pulled for it: `llama3.1:8b`, `granite3.3:8b`
and `mistral-nemo:12b`.

## Why ministral-3:14b

Four models answered all 18 right: `gemma4:12b`, `qwen3:14b`, `gpt-oss:20b` and `ministral-3:14b`. Of those,

- `ministral-3:14b` is quickest to a whole Reply (1.5 s), as it does not think, and its only wrong tool is one extra
  Lookup of "report" to answer the follow-up. It streams slowest per character, but its Replies are short.
- `gpt-oss:20b` comes next, at 2.4 s for a whole Reply, with as many right tools (15/18), first words sooner (0.1 s),
  faster streaming and Thinking to show. Its wrong tools are a `show_search` after looking the travel policy up, and,
  twice, a Lookup of the Annual Report 2025 to answer the follow-up; once it took 7.4 s to its first words.
- `qwen3:14b` picks the right tool most often (16/18), but thinks at length: 8.1 s for a whole Reply, 7 to 16 s with a
  Lookup or a shown search. Its wrong tools are a `show_search` after looking the travel policy up.
- `gemma4:12b`, the default before, streams fastest, but looks up far more than it needs (5 to 7 Lookups for the travel
  policy, sometimes with a search shown too, 11 to 20 s), and looks each report up again for the follow-up.

The others answer too often wrong: `qwen3.5:9b`, `llama3.1:8b` and `mistral-nemo:12b` show a search for "reports",
which finds nothing, `llama3.1:8b` also looks up "thank you", and `granite3.3:8b` never calls a tool.
With 3 rounds, a difference of one or two answers is within noise; the speed difference is not, though between
`ministral-3:14b` and `gpt-oss:20b` it is under a second.

## Consequences

- `ministral-3:14b` cannot think, so its Replies have no Thinking: the "Thought" parts of
  [ADR 0002](./0002-reply-timeline-and-steps.md) show only with a model that thinks, set with `OLLAMA_MODEL`. The Engine
  still sends no `think` option, so every candidate works.
- The verification of tickets 04 and 05 was recorded with `gemma4:12b`, and ticket 04 expects Thinking, so their
  `record.mjs` and Manual Test Steps set `OLLAMA_MODEL=gemma4:12b`.

## Considered Options

- **Keeping `gemma4:12b`**: the default before, about as fast to first words, but it looks up several times as often
  as it needs, so its Replies to a lookup take ten times as long.
- **`qwen3:14b`**: the best tool use and Thinking to show, at five times the wait for a whole Reply.
- **`gpt-oss:20b`**: as right, sooner to first words and with Thinking to show, at about 1.6 times the wait for a
  whole Reply; the one to pick if Thinking matters more than the wait.
- **A one-off measurement in the ADR alone**: cheaper, but the next model or machine would start from nothing; the
  comparison is a script and a Question set, and the ADR is rewritten from its output.
