# 07: Search states

**User value:** the Search page always tells the user what is going on: what to do, that nothing matched, or that
something went wrong and they can retry.

**Blocked by:** 06-basic-search

## User Stories

**As a** user, **I want** the Search page to explain itself when there are no results, **so that** I am never left
looking at a blank page.

Scenario: Empty query
Given the user opens the Search page with no query
When the page loads
Then they see the prompt "Search the documents" and no results

Scenario: Clearing the query
Given the user has searched for "policy"
When they clear the search box
Then the prompt "Search the documents" shows again
And the address bar shows `/search` with no `q`

Scenario: No matches
Given the user is on the Search page
When they search for "zzzz"
Then they see "No results for "zzzz""

Scenario: Search fails
Given the search service fails
When the user searches for "policy"
Then they see "Search failed, try again" with a Retry button

Scenario: Retry after a failure
Given the user sees "Search failed, try again"
When the service works again and they click Retry
Then they see the results for their query

## Manual Test Steps

1. Run `task dev` and open `/search` → "Search the documents" shows, and there are no results.
2. Type "zzzz" → "No results for "zzzz"".
3. Type "policy" and then clear the box → the prompt is back and the URL is `/search`.
4. Make the search fail (for example by setting the documented env var or fixture switch that forces failures)
   and search "policy" → "Search failed, try again" with a Retry button.
5. Undo the failure and click Retry → the results for "policy" show.
6. Open Storybook → the Search widget has a story for each state: prompt, results, no results and error.

## Decisions

- Empty query: the prompt "Search the documents".
- No matches: "No results for "<query>"".
- Failure: "Search failed, try again" with a Retry button that re-runs the same query.
- The implementer provides a documented way to force search failures in dev, so the error state can be tested
  by hand.
- Each state has a widget Storybook story, with the hooks layer mocked.
