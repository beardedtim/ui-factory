# 02: Search session

**User value:** Search behaves exactly as before for the user, while its rules now live in a **Search session**
(see `.docs/GLOSSARY.md`) that is tested on its own, can be placed anywhere on screen, and mirrors its **Query** in
the URL only where a page chooses to.

**Blocked by:** 01-e2e-suite

## User Stories

**As a** user, **I want** Search to keep working as it does today, **so that** nothing I rely on changes.

Scenario: Results as you type
Given the user is on the Search page
When they type "policy"
Then, after a short pause, they see every document whose title or snippet contains "policy", each with its title,
type and snippet

Scenario: Typing quickly
Given the user is on the Search page
When they type "report" quickly
Then the results show matches for "report", not for a partial word

Scenario: The search is in the URL
Given the user has searched for "policy"
When they look at the address bar
Then it shows `/search?q=policy`
And pressing Back leaves the Search page rather than stepping through earlier searches

Scenario: Sharing or reloading a search
Given a link to `/search?q=policy`
When the user opens it, with or without JavaScript
Then the search box contains "policy" and the matching results already show

Scenario: Empty query and clearing it
Given the user has searched for "policy"
When they clear the search box
Then the prompt "Search the documents" shows, and the address bar shows `/search`

Scenario: No matches
Given the user is on the Search page
When they search for "zzzz"
Then they see "No results for "zzzz""

Scenario: Search fails and recovers
Given the search service fails
When the user searches for "policy"
Then they see "Search failed, try again" with a Retry button straight away
And once the service works again, clicking Retry shows the results for "policy"

Scenario: A shared link to a failing search
Given the search service fails
When the user opens `/search?q=policy`, with or without JavaScript
Then they see "Search failed, try again" with a Retry button, and the box contains "policy"

Scenario: Previous results stay while the next search runs
Given the user sees the results for "policy"
When they change the query to "report"
Then the "policy" results stay on screen until the "report" results replace them

**As a** developer, **I want** a Search session that knows nothing about the URL, **so that** I can put a search in
any pane and choose per page whether the URL mirrors it.

Scenario: A session without a URL
Given a Search session hosted with no starting Query and no URL mirroring
When the user types "policy" in it
Then it shows the "policy" results and the address bar does not change

Scenario: Two sessions on one screen
Given two Search sessions on the same screen
When the user types in one
Then the other keeps its own Query and results

Scenario: Widget stories use a real session
Given Storybook is open
When the reviewer opens the Search widget's stories
Then there is a story for the prompt, results, no results, and failed with Retry
And in each story typing in the box runs a real search against the story's own results

## Manual Test Steps

1. Run `task e2e` → every test passes, with no test changed since ticket 01.
2. Run `task dev`, open Search and type "policy" → after a short pause, the matching documents show, each with
   title, type and snippet.
3. Type "POLICY" → the same results.
4. Look at the address bar → `/search?q=policy`. Press Back → you leave the Search page.
5. Open `/search?q=policy` again and reload → the box still says "policy" and the results are there.
6. Disable JavaScript and open `/search?q=report` → the matching results are rendered. Re-enable JavaScript.
7. Open `/search` → "Search the documents" shows, and there are no results.
8. Type "zzzz" → "No results for "zzzz"".
9. Type "policy", then clear the box → the prompt is back and the URL is `/search`.
10. Create `.search-fails` in the repo root and search "policy" → "Search failed, try again" with a Retry button,
    straight away (no wait of several seconds).
11. Reload `/search?q=policy` with `.search-fails` still there → the failure message and Retry show, with
    "policy" in the box.
12. Delete `.search-fails` and click Retry → the results for "policy" show.
13. Run `task storybook` and open the Search widget → stories for prompt, results, no results and failed with
    Retry; in the results story, typing another query shows that query's results.
14. Run `task check` → passes, and reports the layers this ticket touched.

## Decisions

- The Search session lives in hooks, behind a provider; widgets read it through a hook.
- The host injects the session's seam: `search` (the function that runs a search), an optional starting Query and
  an optional `onQueryChange`. The session never reads or writes the URL itself.
- The `/search` route is one host: it passes `searchDocuments`, seeds the session from `q` once on page load, and
  writes the URL with `replace` (no history entries). After the first load the session ignores URL changes; nav
  links reload the page, so nothing in the app changes `q` under a live session.
- Results come from TanStack Query, keyed by the Query. The route's server loader preloads `q` with
  `prefetchQuery`, using the same query options the session uses (exported from hooks), so a failure does not
  reach the route's error page.
- A search that fails on the server renders the failed state without JavaScript, and the browser shows the same
  failure on hydration rather than silently refetching, until Retry.
- One Query, set when typing pauses for 300 ms, drives both the search and `onQueryChange`. The search box stays
  uncontrolled, starting from the starting Query.
- An empty Query never calls `search`: it is the prompt state, and the URL drops `q`.
- Previous results stay while a new search runs (`keepPreviousData`). No loading indicator yet (ticket 03).
- No automatic retries (`retry: false`), so a failure shows at once. Retry re-runs the current Query.
- Returning to a Query already searched shows the cached results and refreshes them in the background.
- Sessions are independent; they share only cached results for the same Query.
- The `SearchState` union (prompt, results, no results, failed, each carrying its Query) is a type in core. The
  pure function that decides it lives in features, tested in plain Vitest. The layer rules stay unchanged.
- The hook gives widgets the Search state, `search(query)` and `retry()`. `DocumentSearch` renders the state it
  is given and decides nothing.
- `withSearch` survives as the Storybook adapter of the same seam: results keyed by Query, an optional starting
  Query, `fails`, and an `onQueryChange` spy, with a fresh QueryClient per story.
- `useSearch.test.tsx` is rewritten against the session with a fake `search` and a real QueryClient: starting
  Query seeds the state; search after a 300 ms pause, only for the last Query when typed quickly; `onQueryChange`
  receives it, and a session without one still works; an empty Query gives the prompt without calling `search`;
  a failure gives the failed state at once and Retry recovers.
- The route has no Vitest test: it only connects things, and the end-to-end suite covers it.
- Terms are in `.docs/GLOSSARY.md`: Search session, Query, Search state.
