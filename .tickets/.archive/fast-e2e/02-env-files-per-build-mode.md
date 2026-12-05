# 02: An env file per build mode

**User value:** the developer can build the app for the end-to-end suite or for a real deployment from one command each,
with that build's settings in its own env file, and a production build cannot be made to fail, slow down or answer with
the scripted assistant.

**Blocked by:** None

## User Stories

**As a** developer, **I want** `vite build --mode e2e` to read the committed `.env.e2e` and `--mode production` to read
the gitignored `.env.production`, **so that** each build's settings live in one place and secrets never reach the repo.

**As a** developer deploying the app, **I want** a production build to have no Dev switches and no scripted assistant,
**so that** a real deployment never even has the option to fail, slow down, or answer from a script.

Scenario: The e2e build takes its settings from `.env.e2e`
Given `.env.e2e` is committed and holds no secrets
When the developer runs the e2e build and starts the server from it
Then the app answers with the scripted assistant, and Dev switches are allowed

Scenario: The production build takes its settings from `.env.production`
Given `.env.production` names a real Engine and its settings
When the developer runs the production build and starts the server from it
Then the Reply comes from that Engine

Scenario: A production build has no Dev switches
Given a server started from a production build
When a request asks for a Dev switch (by env var or with the request)
Then the app behaves as if no switch existed: search and the assistant neither fail nor slow down on purpose

Scenario: A production build has no scripted assistant
Given `.env.production` names no Engine
When the developer builds for production, or starts the server from that build
Then it fails, saying an Engine must be set, instead of answering from the script

Scenario: `.env.production` stays out of git
When the developer runs `git status` with a `.env.production` in the repo root
Then it is not listed: the file is gitignored

Scenario: `task dev` and `task dev:together` are unchanged
Given no env file but `.env.together` exists
When the developer runs `task dev`
Then the app reads no env file, and answers with the scripted assistant as before
And only `task dev:together` loads `.env.together`

## Manual Test Steps

1. Build with `--mode e2e`, start the server from the build, ask a Question at `/assistant` → the scripted Reply.
2. Write a `.env.production` with `ASSISTANT_ENGINE=ollama` (no paid key; needs Ollama) and build with
   `--mode production`; start it and ask a Question → the Reply comes from Ollama.
3. Remove the Engine from `.env.production` and build → the build or the start fails, saying an Engine must be set.
4. Try every Dev switch against the production server (env var at start) → nothing fails or slows down.
5. `git status` → `.env.production` is not listed; `.env.e2e` is tracked.
6. `task dev`, ask a Question → the scripted Reply, as before. Never run `task dev:together` without the developer's
   go-ahead.
7. Read the new ADR → it replaces ADR 0005's "no env files" rule, and ADR 0005 says it is superseded.

## Decisions

- Each build mode reads its own env file: `.env.e2e` (committed, no secrets), `.env.production` (gitignored, real
  settings and secrets).
- `task dev` reads no env file; `.env.together` is still loaded only by `task dev:together`, which needs the developer's
  go-ahead.
- A production build has no Dev switches and no scripted assistant at all, not merely turned off.
- A new ADR records this and supersedes ADR 0005's rule that no env file is loaded.
