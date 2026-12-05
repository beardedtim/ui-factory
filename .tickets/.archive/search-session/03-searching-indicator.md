# 03: Searching indicator

**User value:** a user always knows when a search is running, and never mistakes earlier results for the answer to
their new query.

**Blocked by:** 02-search-session

## User Stories

**As a** user, **I want** to see that my search is running, **so that** I know the results on screen are about to
change and I don't mistake them for the answer to my new query.

Scenario: Searching with results on screen
Given the user sees the results for "policy"
When they change the query to "report" and the search takes a moment
Then "Searching…" replaces the "policy" results
And when the search finishes, "Searching…" goes and the "report" results show

Scenario: Returning to an earlier query
Given the user has searched for "policy", then for "report"
When they change the query back to "policy"
Then the "policy" results show straight away, with no "Searching…", while they refresh in the background

Scenario: Searching from the prompt
Given the user sees "Search the documents"
When they type "policy" and the search takes a moment
Then "Searching…" shows in place of the prompt, until the results show

Scenario: Searching after no matches
Given the user sees "No results for "zzzz""
When they change the query to "policy" and the search takes a moment
Then "Searching…" shows in place of "No results for "zzzz"", until the results show

Scenario: Retrying
Given the user sees "Search failed, try again"
When they click Retry and the search takes a moment
Then "Searching…" shows in place of "Search failed, try again", until the outcome shows

Scenario: Screen readers hear it
Given a screen reader user is on the Search page
When a search starts running
Then the screen reader announces "Searching…"

Scenario: Clearing the box
Given a search for "report" is running
When the user clears the box
Then the prompt "Search the documents" shows, with no "Searching…"

Scenario: Fast searches
Given searches are fast
When the user searches
Then "Searching…" may flash briefly, and the results show as soon as they arrive

## Manual Test Steps

1. Create `.search-slow` in the repo root, run `task dev` and open `/search` → the prompt shows.
2. Type "policy" → "Searching…" replaces the prompt for about 2 seconds, then the results show.
3. Change the query to "report" → "Searching…" replaces the "policy" results for about 2 seconds, then the
   "report" results show. Change it back to "policy" → its results show straight away, with no "Searching…".
4. Type "zzzz", wait for "No results for "zzzz"", then type "policy" → "Searching…" replaces the no-results
   message until the results show.
5. Clear the box while a search is running → the prompt shows, with no "Searching…".
6. Also create `.search-fails` and search "policy" → after about 2 seconds, "Search failed, try again" with
   Retry. Delete `.search-fails` and click Retry → "Searching…" replaces the failure message, then the results
   show.
7. Turn on a screen reader (or inspect the accessibility tree) and search → "Searching…" is announced as a status.
8. Delete `.search-slow` → searches are fast again, with no restart.
9. Run `task storybook` and open the Search widget → a story for searching in place of earlier results, and one
   for searching from the prompt.
10. Run `task e2e` → passes, including the new tests for the searching indicator.
11. Run `task check` → passes, and reports the layers this ticket touched.

## Decisions

- "Searching…" shows immediately when a search starts, with no delay.
- "Searching…" replaces whatever is on screen: the prompt, earlier results, no-results or failure message. This
  supersedes ticket 02's "Previous results stay while the next search runs" (and its `keepPreviousData`).
- A Query with cached results shows them at once; their background refresh shows no "Searching…".
- "Searching…" is announced to screen readers as a status.
- Whether a search is running is part of the Search state, alongside prompt, results, no results and failed,
  decided by the same pure function in features.
- A `.search-slow` flag file in the repo root makes every search take 2 seconds, read on every search like
  `.search-fails`, so no restart is needed. It is documented next to `.search-fails`.
- `withSearch` gains `slow`: a search that never settles, for the searching stories.
- New widget stories: searching in place of earlier results, and searching from the prompt.
- The session's Vitest tests gain: the session is searching in place of earlier results, and a Query with cached
  results shows them without searching.
- The end-to-end suite gains tests for the indicator, using `.search-slow`.
- Filters are out of scope; the indicator is built so a later filter change shows it the same way.
