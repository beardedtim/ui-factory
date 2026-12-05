# 15: The server reaches nothing outside

**User value:** the engineer can trust that every decision is plain code in the server and every touch of the
outside is in an Adapter, because the checks fail the moment either leaks into the other.

**Blocked by:** 10-one-adapter-asks-a-model, 14-documents-and-manifest-adapters, and fast-e2e's
03-dev-switches-from-config

## User Stories

**As the** engineer, **I want** the server to be unable to reach the network, the file system or the environment,
**so that** all of it can be proven by plain tests with what the wiring would hand it.

**As the** engineer, **I want** an Adapter to be unable to use the server's logic, **so that** Adapters stay thin
enough to replace.

Scenario: The server may not use Node
Given a file in the server that imports `node:fs`
When the developer runs `task boundaries`
Then it fails, saying the server may use no packages and no Node built-ins

Scenario: The server may not call out
Given a file in the server that calls `fetch`, or reads `process.env`
When the developer runs `task lint`
Then it fails, saying the server is given what it needs by the app's wiring

Scenario: An Adapter may not read settings
Given a file in infrastructure that reads `process.env`
When the developer runs `task lint`
Then it fails, saying only the app's wiring reads settings

Scenario: An Adapter may not use the server's logic
Given a file in infrastructure that imports a function from the server
When the developer runs `task boundaries`
Then it fails, saying infrastructure may import only types from the server

Scenario: A test may not slip past
Given a test in the server that calls `fetch`
When the developer runs `task lint`
Then it fails too

Scenario: The app works as before
When the user searches, chats with the script, and, with Ollama, with a model
Then everything behaves as before, each Dev switch included

## Manual Test Steps

1. `grep -rn "node:\|process\.env\|fetch(" src/server` → nothing.
2. Add `import { readFileSync } from 'node:fs'` to a server file, `task boundaries` → fails, naming the server's
   rule. Revert.
3. Add `await fetch('http://example.com')` to a server file, then to a server test, `task lint` → fails both times.
   Revert. The same with `process.env.HOME` → fails. Revert.
4. Add `process.env.HOME` to an infrastructure file, `task lint` → fails. Revert.
5. In an infrastructure file, import a function (not a type) from the server, `task boundaries` → fails, naming
   infrastructure's rule. Revert.
6. `task dev`: search, ask "research travel", try a Dev switch; with Ollama, `ASSISTANT_ENGINE=ollama task dev` and
   ask "what does our travel policy say?" → all as before.
7. Read ADR 0006 and the server and infrastructure READMEs → they state these rules.
8. `task check` and `task e2e` → pass.

## Decisions

- The server may import core and shared, and use no package and no Node built-in; lint forbids `fetch` and
  `process.env` there, tests included. It is given everything by the app's wiring, the Dev switches included,
  however fast-e2e 03 left them: they are not an Adapter.
- infrastructure may import only types from the server (and core and shared), may use `node:*` and the network, and
  may not read `process.env`.
- Only the app's wiring reads the environment.
- Out of scope, until a UI-side person exists: splitting app into shell and wiring, and a check of who may write
  where.
