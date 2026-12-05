# 14: Documents and the Manifest come through Adapters

**User value:** the engineer replaces the fixture documents, or where the Manifest comes from, with a real API by
changing one file in the infrastructure Layer and the app's wiring; Search and the Manifest behave as before.

**Blocked by:** 10-one-adapter-asks-a-model

## User Stories

**As the** engineer, **I want** the server to say what it needs, "find documents for a Query" and "read the
Manifest", and an Adapter to answer each, **so that** a real documents API or Manifest API is one new file.

Scenario: Each outside system has one Adapter
When the developer lists the infrastructure Layer
Then it holds one Adapter each for asking a model, finding documents and reading the Manifest

Scenario: Search works as before
When the user searches for "policy" on `/search`, and asks the assistant "search for policy" and "research travel"
Then the same documents are found in all three, as before

Scenario: The search Dev switches work as before
Given the Dev switch for a failed or a slow search is on
When the user searches
Then the search fails with Retry, or shows the searching indicator for 2 seconds, as before

Scenario: The Manifest works as before
Given the app is started with `FEATURES=search`
When the user opens `/assistant`
Then they are sent home, and the Assistant is not in the navigation

Scenario: New documents touch only infrastructure and the app's wiring
Given a developer adds a stand-in Adapter that finds one document, "Stand-in Policy", for every Query
When they pick it in the app's wiring
Then `/search` and the assistant's "research travel" both find "Stand-in Policy"
And no file in core, server, or any other Layer changed

Scenario: Each Adapter keeps its contract
When the developer runs `task check:infrastructure`
Then the Contract tests for finding documents and for reading the Manifest run against their Adapters, and pass

## Manual Test Steps

1. `ls src/infrastructure` → the model Adapter, a documents Adapter, a Manifest Adapter. `ls src/server` → no
   documents fixture and no `manifest.json`.
2. `task dev`, search "policy" on `/search`; in `/assistant` ask "search for policy", then "research travel" → the
   same documents as before, in all three.
3. Start `task dev` with the failed search switch, then the slow search switch → failed search with Retry; the
   searching indicator for about 2 seconds.
4. `FEATURES=search task dev`, open `/assistant` → sent home.
5. Add a stand-in documents Adapter that always finds "Stand-in Policy", pick it in the app's wiring, `task dev`,
   search anything and ask "research travel" → "Stand-in Policy" both times; `git status` → only infrastructure and
   the app's wiring changed. Revert.
6. `task check:infrastructure` → the three Contract tests pass.
7. `task check` and `task e2e` → pass.

## Decisions

- The server writes two more function types in its own words: find the documents for a Query, and read the Manifest.
  Each has a Contract test beside it and one Adapter in infrastructure.
- Finding is the Adapter's job: the fixture Adapter matches title and snippet as today; a real API would search for
  itself. Failing and slowing a search on a Dev switch stays the server's.
- The Manifest fixture file moves with its Adapter; the wiring reads `FEATURES` and hands it over.
- A durable Conversation store is out of scope: it stays in memory in the server until it needs a database.
