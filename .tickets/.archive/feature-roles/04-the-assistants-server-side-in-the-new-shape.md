# 04: The Assistant's server side in the new shape

**User value:** a person can read the Assistant API, its Engines and its Adapters in the Assistant's folder, as logic
and edge, with every Contract test intact.

**Blocked by:** `02-search-in-the-new-shape`

**Prototype:** None

## User Stories

**As a** person reading the code, **I want** the Assistant's server side in the Assistant's folder, **so that** what
the assistant decides and what touches the outside are told apart by file name.

Scenario: Decisions are logic
Given the Assistant's folder after this ticket
When I look for the Assistant API's answers, the Engines, the model's input and tools, and the Conversation store
Then I find them as logic files, using no package, no Node built-in, no `fetch` and no settings

Scenario: The outside is edge
Given the Assistant's folder
When I look for what talks to Ollama or Together, and the HTTP routes of the Assistant API
Then I find them as edge files

Scenario: Contracts are kept
Given the Contract tests for the Assistant API, the Engine and asking a model
When I run the unit tests
Then every implementation and its Fake still runs its Contract test, and all pass

Scenario: The Events helper has one home
Given the Server-Sent Events helper
When I look for it
Then it is in the Assistant's folder, its only user

Scenario: The model comparison still runs
Given Ollama is running
When I run `task compare-models`
Then it drives an Engine as before

**As a** user of the app, **I want** the assistant to behave exactly as before.

Scenario: The assistant is unchanged
Given the app is running with the scripted assistant
When I ask a Question, stop a Reply, retry, rename and delete a Conversation, and reopen one
Then everything looks and behaves as it did before this ticket

Scenario: A rule still bites
Given an Assistant logic file that uses `fetch`
When I run `task check`
Then it fails, saying only edge files may

## Manual Test Steps

1. Open the Assistant's folder → the server-side files are there, each named logic or edge; `src/server` and
   `src/infrastructure` are gone.
2. Run `task test` → the Contract tests for the Assistant API, the Engine and asking a model run and pass.
3. Run `task dev`, ask "search for policy" → the Reply streams with its Steps, and Search opens in the Workspace.
4. Run `ASSISTANT_FAILS=1 task dev`, ask anything → the failure shows as before.
5. Run `task check` with `e2e/` unedited → it passes.
6. With the developer's go-ahead only: `task dev:together` still answers through Together.

## Decisions

- The server side is re-filed, not redesigned: ADRs 0001, 0002, 0003, 0005 and 0011 stay true.
- Plain code becomes logic; Adapters, routes and anything reading settings become edge.
- The server's old rule (no package, no Node built-in, no `fetch`, no settings) is now simply the logic rule.
- Each interface keeps its Contract test and its one Fake.
- The browser-side screens of the Assistant stay in the old Layers until ticket 05.
- Never run `task dev:together` without the developer's go-ahead.
- Built beside ticket 03: `src/server` and `src/infrastructure` hold nothing of the Assistant after this ticket, and are
  gone once ticket 03 moves the Manifest and the Dev switches (manual step 1).
- Until then, and until ticket 05 moves the Assistant's types out of core, a logic file may import the old core and
  server Layers, which may use no package and no Node built-in either; nothing else of the old Layers.
- The system prompt keeps its own text file, named for its role: `assistantSystemPrompt.logic.md`.
- The API routes' handlers are an edge file; the files under `src/app/routes/api/assistant/` only register them.
