# 02: Dev switches in one commented file

**User value:** a developer who wants to see a failure or a slow state flips one documented switch in
`config/dev.yaml`, instead of knowing the names of hidden flag files, and the app picks it up without a restart.

**Blocked by:** None

## User Stories

**As a** developer, **I want** every Dev switch in one committed file, each with a comment saying what it does and why
I would turn it on, **so that** I can try the error and waiting states by hand without reading the code.

Scenario: The file documents every switch, all off
When the developer opens `config/dev.yaml`
Then it has `search.fails`, `search.slow`, `assistant.fails`, `assistant.slow` and `assistant.drops`, each `false`
And each has a comment saying what it does and why to turn it on

Scenario: Search fails
Given `search.fails: true`
When the user searches on /search, or types a Query in the Workspace's Search
Then they see that the search failed, with Retry, as they did with the old flag file

Scenario: Search is slow
Given `search.slow: true`
When the user searches
Then the searching indicator shows for about 2 seconds before the results

Scenario: The assistant fails
Given `assistant.fails: true`
When the user asks a Question, opens History, renames, deletes, or edits the Workspace
Then they see "Something went wrong, try again" with Retry, or History failing to load, as with the old flag file

Scenario: The assistant is slow
Given `assistant.slow: true`
When the user asks the scripted assistant a Question
Then the Reply arrives a few words at a time, about 300 milliseconds apart, and a Step runs for about 1.5 seconds

Scenario: The assistant drops
Given `assistant.drops: true`
When the user asks the scripted assistant a Question
Then the Reply stops halfway, marked "Response interrupted", with Retry

Scenario: No restart needed
Given the app is running
When the developer saves a change to `config/dev.yaml`
Then the next request uses it

Scenario: A missing file means all off
Given `config/dev.yaml` is deleted
When the user searches or asks a Question
Then everything works normally

Scenario: The old flag files do nothing
Given a `.search-fails` file in the repo root
When the user searches
Then the search works

Scenario: The end-to-end suite uses the switches
When the developer runs `task e2e`
Then every spec that needed a failure or a slow state passes by setting a Dev switch
And `config/dev.yaml` is back to all off when the suite ends

## Manual Test Steps

1. Open `config/dev.yaml` → five switches, all `false`, each with a comment saying what it does and why.
2. `task dev`, set `search.fails: true`, save, search /search for "policy" → the failed state with Retry; set it back to
   `false`, press Retry → results.
3. Set `search.slow: true` → a search shows the searching indicator for about 2 seconds.
4. Set `assistant.fails: true`, ask "hello" in /assistant → "Something went wrong, try again" with Retry; reload →
   History fails to load. Set it back.
5. Set `assistant.slow: true`, ask "research policy" → text arrives slowly and each Step runs about 1.5 seconds.
6. Set `assistant.drops: true`, ask "hello" → the Reply stops halfway, "Response interrupted", with Retry.
7. Set everything back; `touch .search-fails`, search → results show (the old flag does nothing); delete it.
8. Delete `config/dev.yaml`, search and ask → everything works; `git checkout config/dev.yaml`.
9. `task e2e` → passes; `git status` → `config/dev.yaml` unchanged.

## Decisions

- One committed `config/dev.yaml`, every switch off, each commented with what it does and why to set it.
- Read on every request: no restart. A missing file means every switch is off.
- Same names-to-effects as the old flag files; the flag files stop working and leave `.gitignore`.
- Only these five switches move; `FEATURES`, `ASSISTANT_API_URL`, `ASSISTANT_ENGINE`, `OLLAMA_*` and the Together key
  stay environment variables.
- `slow` and `drops` affect only the scripted assistant, as the flags do today.
- e2e writes the same file all servers read, as it shared the flag files, and restores it after each spec.
- New glossary term **Dev switch**: one of the switches in `config/dev.yaml` that makes the app fail or slow down on
  purpose, for testing by hand. _Avoid_: flag, feature flag (that is the Manifest).
