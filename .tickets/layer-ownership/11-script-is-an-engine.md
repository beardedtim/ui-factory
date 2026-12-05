# 11: The script is an Engine like any other

**User value:** the Assistant API has one way to get a Reply, the script and the model are held to the same promises
by one Contract test, and the model comparison drives an Engine directly.

**Blocked by:** 10-one-adapter-asks-a-model

## User Stories

**As the** engineer, **I want** the scripted assistant to be an Engine beside the model-driven one, **so that** I
change how Replies are written without touching how Conversations are kept or answered over HTTP.

**As the** developer comparing models, **I want** the comparison to drive an Engine directly, **so that** it does not
depend on the Assistant API's insides.

Scenario: Two Engines, one path
When the developer reads the server Layer
Then it holds the scripted Engine and one model-driven Engine, with its system prompt and tools
And the Assistant API gets every Reply from an Engine, the script when `ASSISTANT_ENGINE` is unset

Scenario: Every Engine keeps one contract
When the developer runs `task check:server`
Then the same Engine Contract test runs against the scripted Engine, and the model-driven Engine with a fake model,
and passes

Scenario: A new Engine touches only the server and the app's wiring
Given a developer adds a stand-in Engine that replies to every Question with one fixed sentence
When they pick it in the app's wiring
Then the assistant replies with that sentence, and History keeps the Conversation
And no file in core, infrastructure, or any other Layer changed, nor the Assistant API's own file

Scenario: The script works as before
Given `ASSISTANT_ENGINE` is unset
When the user asks "search for policy", "research travel", "think first", "what am I looking at?" or "show me
formatting"
Then the Replies are as before
And the Dev switches for a slow and a dropped Reply still affect them, and only them

Scenario: The model works as before
Given `ASSISTANT_ENGINE=ollama` and Ollama running
When the user asks, follows up, and asks to see a search
Then the Reply thinks, looks up, shows a search, stops at its Step limit, and remembers the Conversation, as before

Scenario: The model comparison still runs
When the developer runs `task compare-models`
Then it compares the models as before
And `task boundaries` fails if it imports anything but the server and infrastructure

## Manual Test Steps

1. `ls src/server` → the scripted Engine and the model-driven Engine are files of their own, beside the Assistant API.
2. `task check:server` → the Engine Contract test runs against both Engines, and passes.
3. Add a stand-in Engine that always replies "Hello from the stand-in.", pick it in the app's wiring, `task dev`, ask
   anything → that Reply, kept in History after a reload of the Conversation; `git status` → only the new file and
   the app's wiring changed. Revert.
4. `task dev`, ask each of the script's Questions → as before. Start it again with the slow Reply switch on, ask
   "research travel" → slow, with Steps, as before.
5. With Ollama: `ASSISTANT_ENGINE=ollama task dev`, ask "what does our travel policy say?", follow up, ask "show me
   the reports" → as before.
6. With Ollama: `ROUNDS=1 task compare-models -- ministral-3:14b` → a comparison report as before.
7. Add an import of `src/core/assistant` to `model-comparison/comparison.ts`, `task boundaries` → fails, naming what
   the model comparison may import. Revert.
8. `task check` and `task e2e` → pass.

## Decisions

- No engines Layer: the server is the one Layer for the logic. Inside it, the Engines are apart from the Assistant
  API, which gets every Reply through the Engine interface.
- The Engine interface, the Reply tools and the messages an Engine keeps with a Turn stay in the server, not core.
- The script is the default Engine; the slow and dropped Reply switches apply only to it.
- One Engine Contract test, beside the Engine interface, run by both Engines.
- `model-comparison/` may import only the server and infrastructure, and drives an Engine directly.
