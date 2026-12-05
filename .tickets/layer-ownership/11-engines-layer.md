# 11: The engines Layer

**User value:** the engines owner owns how the assistant writes its Replies (the script, the prompt, the tools and
the tool loop) for every model, so a new provider is only an adapter, and every Engine is held to one contract.

**Blocked by:** 10-infrastructure-layer

## User Stories

**As the** engines owner, **I want** the scripted assistant and the model-driven Engine in a Layer of mine, **so
that** I change how Replies are written without touching storage, HTTP or a provider.

**As the** server owner, **I want** the script to be an Engine like any other, **so that** the Assistant API has one
way to get a Reply.

**As the** developer comparing models, **I want** the comparison to drive an Engine directly, **so that** it no longer
depends on the server's internals.

Scenario: Engines hold every way of writing a Reply
When the developer lists the engines Layer
Then it holds the scripted Engine, one model-driven Engine, its system prompt and its tools

Scenario: Engines know no provider
When the developer runs `task boundaries`
Then the engines Layer may import only core and shared
And the model-driven Engine is given its model by the app

Scenario: Every Engine keeps one contract
When the developer runs the engines' check
Then the same Engine contract test runs against the scripted Engine, and the model-driven Engine with a fake model,
and passes

Scenario: A new Engine touches only engines and the app's wiring
Given a developer adds a stand-in Engine that replies to every Question with one fixed sentence
When they add it to engines and pick it in the app's wiring
Then the assistant replies with that sentence, and History keeps the Conversation
And no file in core, server, infrastructure, or any other Layer changed

Scenario: The script works as before
Given `ASSISTANT_ENGINE` is unset
When the user asks "search for policy", "research travel", "think first", "what am I looking at?" or "show me
formatting"
Then the Replies are as before, and `assistant.slow` and `assistant.drops` still affect them

Scenario: The model works as before
Given `ASSISTANT_ENGINE=ollama` and Ollama running
When the user asks, follows up, and asks to see a search
Then the Reply thinks, looks up, shows a search, stops at its Step limit, and remembers the Conversation, as before

Scenario: The model comparison still runs
When the developer runs `task compare-models`
Then it compares the models as before
And `task boundaries` fails if it imports anything but core and engines

## Manual Test Steps

1. `ls src/engines` → the scripted Engine, the model-driven Engine, the system prompt.
2. `task boundaries` → passes; engines import only core and shared; `model-comparison/` imports only core and engines.
3. `task check:engines` → the Engine contract runs against both Engines, and passes.
4. Add a stand-in Engine to engines that always replies "Hello from the stand-in.", pick it in the app's wiring,
   `task dev`, ask anything → that Reply, kept in History; `git status` → only engines and the app's wiring changed.
   Revert.
5. `task dev`, set `assistant.slow: true`, ask "research travel" → slow, with Steps, as before. Set it back.
6. With Ollama: `ASSISTANT_ENGINE=ollama task dev`, ask "what does our travel policy say?", follow up, ask "show me
   the reports" → as before.
7. With Ollama: `task compare-models -- ministral-3:14b` with `ROUNDS=1` → a comparison report as before.
8. `task check` and `task e2e` → pass.

## Decisions

- engines: the scripted Engine and one model-driven Engine (prompt, tools, tool loop, Step limit) for every provider;
  imports core and shared; the app hands it its model.
- The Engine interface, the Reply tools and the messages an Engine keeps with a Turn are in core, in neutral terms:
  nothing in them names or mirrors a provider. The Engine will change often, so a new or replaced Engine must touch
  only engines and the app's wiring.
- The script is the default Engine, so the Assistant API has one path; `slow` and `drops` apply only to it.
- Each Engine runs one Engine contract test from core.
- `model-comparison/` may import only core and engines, and drives an Engine directly.
