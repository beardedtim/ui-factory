# 06: Basic search

**User value:** a user can type on the Search page and see matching documents as they type, and can share or
reload a search.

**Blocked by:** 04-manifest-drives-nav-and-home

## User Stories

**As a** user, **I want** results to appear as I type, **so that** I find documents without pressing a button.

Scenario: Results as you type
Given the user is on the Search page
When they type "policy"
Then, after a short pause, they see every document whose title or snippet contains "policy"
And each result shows its title, its type (for example "Policy" or "Report") and its snippet

Scenario: Case doesn't matter
Given the user is on the Search page
When they type "POLICY"
Then they see the same results as for "policy"

Scenario: Typing quickly
Given the user is on the Search page
When they type "report" quickly
Then the results show matches for "report", not for a partial word typed along the way

Scenario: The search is in the URL
Given the user has searched for "policy"
When they look at the address bar
Then it shows `/search?q=policy`

Scenario: Sharing or reloading a search
Given a link to `/search?q=policy`
When the user opens it
Then the search box contains "policy" and the matching results already show
And they show even with JavaScript disabled

## Manual Test Steps

1. Run `task dev`, open Search and type "policy" → after a short pause, the matching documents show, each with
   title, type and snippet.
2. Type "POLICY" → the same results.
3. Look at the address bar → `/search?q=policy`.
4. Reload the page → the box still says "policy" and the results are there.
5. Disable JavaScript and open `/search?q=report` → the matching results are rendered.
6. Run `task check` → passes, and reports the layers this ticket touched.

## Decisions

- There are about 20 fixture documents, each with a title, snippet and type.
- Matching is case-insensitive against title and snippet.
- Search runs as you type, debounced.
- The query lives in the URL as `q`. Reloads and shared links render server-side.
- The Document and SearchResult types live in core. Features exposes `searchDocuments(query)`, backed by a
  fixture TanStack server function that a real API can replace by changing only features.
- Widgets are tested as Storybook stories with the hooks layer mocked. Custom hooks are tested in Vitest.
- Rich search (filters, facets and so on) is a later epic.
