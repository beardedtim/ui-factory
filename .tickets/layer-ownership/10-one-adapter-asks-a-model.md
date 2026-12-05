# 10: One Adapter asks a model, for Ollama and Together

**User value:** the engineer adds or swaps the model behind the assistant by changing one file in the infrastructure
Layer and the app's wiring, and the Assistant behaves as before on Ollama and on Together.

**Blocked by:** 09-server-layer, and the fast-e2e epic (all of it)

## User Stories

**As the** engineer, **I want** the server to say, in its own words, how it asks a model, and one Adapter to do the
asking for every model that speaks the OpenAI chat format, **so that** a new or replaced model never touches the
server's logic.

**As a** UI-side person, **I want** none of this in core, **so that** core stays the small contract I build against.

Scenario: One Adapter, two outside systems
When the developer lists the infrastructure Layer
Then it holds one Adapter that asks a model, used for Ollama and for Together with different settings
And no code that speaks Ollama's own chat format is left anywhere

Scenario: Ollama works as before
Given `ASSISTANT_ENGINE=ollama` and Ollama running
When the user asks "what does our travel policy say?", follows up, and asks "show me the reports"
Then the Reply thinks, looks up, shows a search, and remembers the Conversation and its earlier lookups, as before

Scenario: Together works as before
Given the developer runs `task dev:together`, approving it
When the user asks "write a haiku about documents"
Then the thinking streams and folds to "Thought", and the haiku streams in, as before
And the key is still loaded only by that task, and never appears in an error

Scenario: A failure still names the system that failed
Given `ASSISTANT_ENGINE=ollama` and Ollama stopped, or running without the model pulled
When the user asks a Question
Then it fails, and the server log names Ollama and its address, or the model, as before

Scenario: A new model touches only infrastructure and the app's wiring
Given a developer adds a stand-in Adapter that answers every Question with one fixed sentence
When they pick it in the app's wiring
Then the assistant replies with that sentence
And no file in core, server, or any other Layer changed

Scenario: Every Adapter that asks a model keeps one contract
When the developer runs `task check:infrastructure`
Then the Contract test for asking a model runs against the Adapter, with a fake of the outside system, and passes
And it never uses the live Together key

Scenario: Only the app's wiring reads settings
When the developer searches infrastructure for `process.env`
Then there is none: the wiring reads `ASSISTANT_ENGINE`, the Ollama and Together settings and the key, and hands
them to the Adapter

Scenario: Core is untouched
When the developer compares core with main
Then nothing about models, tools or Engines was added to it

## Manual Test Steps

1. `ls src/infrastructure` → one Adapter that asks a model, its test, and a README.
2. `git diff main --stat -- src/core` → no change.
3. `grep -rn "process.env" src/infrastructure` → nothing. `grep -rn "api/chat" src` → nothing (Ollama's own format).
4. `task check:infrastructure` → passes, against a fake of the outside system, never the live key.
5. With Ollama: `ASSISTANT_ENGINE=ollama task dev`, ask "what does our travel policy say?", follow up with "and
   expenses?", then "show me the reports" → thinking, lookup Steps, a shown search, and the follow-up knows the first
   answer, as before.
6. Stop Ollama, ask anything → the Question fails and the server log names Ollama's address. Start it again, set
   `OLLAMA_MODEL=no-such-model`, ask → it fails naming the model.
7. Add a stand-in Adapter to infrastructure that always answers "Hello from the stand-in.", pick it in the app's
   wiring, `task dev`, ask anything → that sentence; `git status` → only infrastructure and the app's wiring changed.
   Revert.
8. Developer only: `task dev:together` (approve), ask "write a haiku about documents" → as before.
9. Read the glossary → **Adapter** is there; read `.docs/adr` → a new ADR replaces 0003's native Ollama format, and
   0006 says core holds only the interfaces the UI builds against.
10. `task check` and `task e2e` → pass.

## Decisions

- infrastructure: one file per outside system, each an **Adapter**: it implements one function type the server
  wrote, imports only the server's types, and holds no logic. Add **Adapter** to the glossary.
- The server writes "ask a model" in its own words: messages, tools, tool results that name their call by id, and
  what streams back (thinking, text, tool calls, done). Not the UI's Events, and nothing in core.
- Built for Ollama and Together only, both through the OpenAI chat format (Ollama's `/v1/chat/completions`), which
  was tried by hand on Ollama 0.40.16: thinking, tool calls with ids and the end of the stream all arrive. Still to
  prove here: sending a tool result back to Ollama by id, and what Ollama says there when a model is not pulled.
- Thinking stays as today: shown to the user, never replayed to the model.
- The tool loop, the prompt, the tools and the Step limit stay in the server; their tests move there, driven by a
  fake model. The Adapter's tests cover only its own translation and its Contract test.
- Each function type between the server and infrastructure has one Contract test beside it, in the server.
- Only the app's wiring reads the environment. `ASSISTANT_ENGINE` keeps its values: unset, `ollama`, `together`.
- The Together key's protections (ADR 0005) stay exactly as they are.
- ADRs: a new one for the OpenAI chat format replacing 0003's native format; 0006 is narrowed to "core holds the
  interfaces the UI builds against", and loses its engines Layer.
