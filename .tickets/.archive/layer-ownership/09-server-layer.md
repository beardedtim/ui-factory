# 09: The server Layer

**User value:** the server owner owns the app's own Assistant API, and the answers to search and the Manifest, in one
Layer, given everything it needs by the app, so they can change it and test it without the rest.

**Blocked by:** 08-pure-features-and-clients

## User Stories

**As the** server owner, **I want** the app's own Assistant API, and the search and Manifest answers, in a Layer of
mine, **so that** no other Layer's owner changes them by accident.

**As the** server owner, **I want** what my Layer needs (its Engine, the documents, the Dev switches, where it keeps
Conversations) handed to it by the app, **so that** I can test it with whatever I pass in, without global state.

Scenario: Features holds no server code
When the developer lists the features Layer
Then it has no server code: the Assistant API, search, Manifest and Engine code have left it

Scenario: The server Layer imports only contracts
When the developer runs `task boundaries`
Then the server Layer may import only core and shared, and the packages on its list

Scenario: The app hands the server what it needs
When the developer reads the app's API routes
Then each one passes its request to the server Layer's Assistant API, which the app put together

Scenario: Conversations are kept as before
Given the app is running
When the user asks Questions in two Conversations, renames one and deletes the other
Then History shows them as before, and a restart still forgets them

Scenario: The other assistant still works
Given `ASSISTANT_API_URL` points at another Assistant API
When the user asks a Question
Then the Reply comes from that API, as before

Scenario: Every engine still works
Given `ASSISTANT_ENGINE` is unset, `ollama`, or `together`
When the user asks a Question
Then the Reply comes from the script, Ollama, or Together, as before

## Manual Test Steps

1. `ls src/features` → no `*.server.ts` and no Engine code.
2. `task boundaries` → passes; the server Layer imports only core and shared.
3. `task check:server` → passes, without a running app.
4. `task dev`: ask "search for policy", "research travel", "think first" → the scripted Replies as before; rename and
   delete in History → as before. Restart → History is empty.
5. With Ollama running: `ASSISTANT_ENGINE=ollama task dev`, ask "what does our travel policy say?" → a model Reply
   with a lookup.
6. `task check` and `task e2e` → pass.

## Decisions

- server: the app's own Assistant API (Conversations, Workspaces, its HTTP answers), the search answer and the
  Manifest answer; imports core and shared.
- The server is given its Engine, documents, Dev switches and Conversation store by the app; no module-level state.
  The store stays in memory, so a restart still forgets Conversations.
- Ollama, Together and the scripted assistant may sit in the server Layer for now; 10 and 11 move them out.
