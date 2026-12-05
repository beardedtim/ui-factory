# Before: the search, Search session, searching indicator, Manifest and not-found e2e tests

Listed from `agentic/fast-e2e` at 48c283b, before ticket 07 changed anything. 35 tests in 5 spec files.

## e2e/search.spec.ts (11)

| # | Test | What it checks |
| --- | --- | --- |
| S1 | Search, as in foundations ticket 06 › typing "policy" shows, after a short pause, every matching document with its title, type and snippet | On `/search`, typing "policy" lists the 5 fixture documents in order; the first shows its title, type and snippet |
| S2 | … › typing "POLICY" shows the same results | The search ignores case |
| S3 | … › typing "report" quickly shows matches for "report", not for a partial word | Typing fast searches once, for the whole word: one URL change, `?q=report` |
| S4 | … › the address bar shows /search?q=policy after searching for "policy" | The Query is mirrored in the URL as `q` |
| S5 | … › opening /search?q=policy shows "policy" in the box and its results already showing | A shared link starts the Search session from its Query, with the box filled and the results shown |
| S6 | … › with JavaScript disabled › opening /search?q=report shows the matching results | The server renders a shared link's box and results without JavaScript |
| S7 | Search states, as in foundations ticket 07 › /search with no query shows "Search the documents" and no results | The prompt, and no results, for an empty Query |
| S8 | … › clearing the box after searching "policy" shows the prompt again, with the address bar at /search | Clearing the box shows the prompt again and drops `q` from the URL |
| S9 | … › searching "zzzz" shows No results for "zzzz" | The no-results message, and no results |
| S10 | … › while searches are forced to fail, searching "policy" shows "Search failed, try again" with a Retry button | The failed state, with Retry, and no results |
| S11 | … › once searches work again, clicking Retry shows the results for "policy" | Retry after a failure searches again and shows the results, with `?q=policy` in the URL |

## e2e/search-session.spec.ts (4)

| # | Test | What it checks |
| --- | --- | --- |
| SS1 | pressing Back after searching leaves the Search page rather than stepping through earlier searches | Each Query replaces the history entry, so Back leaves `/search` |
| SS2 | opening /search?q=policy while the search service fails shows the failure and Retry, with "policy" in the box | A shared link to a failing search shows the failure, Retry and the Query |
| SS3 | a shared link to a failing search keeps showing the failure once the page loads, until Retry | A failure the server rendered stays after hydration (no search on load), until Retry shows results |
| SS4 | with JavaScript disabled › opening /search?q=policy while the search service fails shows the failure and Retry | The server renders a failing shared link's failure, Retry and Query without JavaScript |

## e2e/searching-indicator.spec.ts (9)

| # | Test | What it checks |
| --- | --- | --- |
| I1 | changing the query with results on screen shows "Searching…" in place of them, until the new results show | Searching in place of earlier results, then the new results, then the status empty |
| I2 | returning to an earlier query shows its results straight away, with no "Searching…" | A cached Query shows its results at once, never "Searching…" |
| I3 | typing from the prompt shows "Searching…" in place of the prompt, until the results show | Searching in place of the prompt, then the results |
| I4 | searching after no matches shows "Searching…" in place of the no-results message, until the results show | Searching in place of no results, then the results |
| I5 | clicking Retry shows "Searching…" in place of the failure, until the outcome shows | Searching in place of the failure while Retry runs, then the results |
| I6 | a running search is announced to screen readers as "Searching…", in a status that is there before it starts | The `status` element exists, empty, before a search and gets "Searching…" when it starts |
| I7 | clearing the box while a search runs shows the prompt, with no "Searching…" | Clearing during a search shows the prompt and empties the status |
| I8 | opening /search?q=policy shows the server-rendered results, with no "Searching…" once the page loads | Results the server rendered stay after hydration, never "Searching…" |
| I9 | with search.slow off, the results show as soon as they arrive | Without the slow Dev switch the results come within 1 s and the status is empty |

## e2e/manifest.spec.ts (7)

| # | Test | What it checks |
| --- | --- | --- |
| M1 | Home and nav follow the Manifest, as in foundations ticket 04 › with every feature available, the nav and the home page show Search and Assistant | Full Manifest: nav and home cards show Search and Assistant |
| M2 | … › the nav and the home cards link to /search and /assistant (layer-ownership ticket 06) | Nav links and home cards point at `/search` and `/assistant` |
| M3 | … › each home card opens its page | Clicking each home card opens its page |
| M4 | … › with only Search available, only Search shows, in the nav and on home | Search-only Manifest: only Search in nav and home |
| M5 | Switched-off features go home, as in foundations ticket 05 › with only Search available, opening /assistant shows the home page with only the Search card | A switched-off feature's address redirects home |
| M6 | … › with only Assistant available, opening /search?q=policy lands on the home page | Same, for Search |
| M7 | The Assistant page › opens from the nav and shows its title | The nav's Assistant link opens the Assistant page |

## e2e/not-found.spec.ts (4)

| # | Test | What it checks |
| --- | --- | --- |
| N1 | Unknown addresses show Page not found, as in foundations ticket 08 › opening /no-such-page shows Page not found under the header and nav, with status 404 | 404 status, the Page not found page and its text, under the nav |
| N2 | … › an unknown address under a known feature shows Page not found | `/search/anything` is not found |
| N3 | … › Go home opens the home page | Go home on the not-found page opens home |
| N4 | … › the app serves a favicon | `/favicon.ico` is served as an image |
