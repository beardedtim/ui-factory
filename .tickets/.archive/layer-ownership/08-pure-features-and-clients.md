# 08: Features become pure, and clients get their own Layer

**User value:** the features owner owns only the logic of what the user sees, with no framework or network in it, and
the clients owner owns how the browser talks to the outside.

**Blocked by:** 03-every-file-belongs-to-a-layer, 07-assistant-api-fakes-and-contract

## User Stories

**As the** features owner, **I want** my Layer to be pure logic, **so that** I can change it and prove it with plain
tests, without a server, a framework or a network.

**As the** clients owner, **I want** the Assistant API client and its Event reading in a Layer of mine, **so that** I
can change how the browser talks to the API without touching feature logic.

Scenario: Features is pure
When the developer runs `task boundaries`
Then the features Layer may import only core and shared, and no package
And it holds the logic of the Conversation, the Workspace and the Search state, and nothing that talks to a server

Scenario: Clients talk to the outside from the browser
When the developer runs `task boundaries`
Then the clients Layer holds the Assistant API client and the Event reader, and may import only core and shared

Scenario: Only the app uses the framework
Given a features or clients file that uses TanStack Start or Router
When the developer runs `task boundaries`
Then it fails, saying only the app may use the framework

Scenario: The Event format lives in one place
When the server writes an Event and the client reads it
Then both use the same shared helper, and every Event arrives as before

Scenario: The app works the same
When the user searches, asks the Assistant, opens History, renames and deletes, and edits the Workspace
Then everything behaves exactly as before

## Manual Test Steps

1. `task boundaries` → passes; the rules list features and clients as importing only core and shared.
2. Add `createServerFn` to a feature → `task boundaries` fails, saying only the app may use the framework. Revert.
3. `task check:features` and `task check:clients` → pass, without starting a server.
4. `task dev`: search /search for "policy"; ask "search for report"; type a new Query in the Workspace; rename and
   delete a Conversation → all as before.
5. `task check` and `task e2e` → pass.

## Decisions

- features: pure client logic only (Conversation, Workspace and Search state); imports core and shared.
- clients: the browser's adapters to the outside (the Assistant API client, the Event reader); imports core and
  shared.
- The app is the only Layer that uses TanStack Start and Router: server functions move to the app.
- The server-sent Event format is one pure helper in shared, used by both sides.
- The server-side code that is still in features moves out in 09-server-layer.
