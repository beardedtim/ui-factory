# Mapping: each removed e2e test → what checks it now

Test ids are those of [before.md](before.md). Before: 35 tests in the five spec files. After: 13
(`e2e/search.spec.ts` 3, `e2e/manifest.spec.ts` 6, `e2e/not-found.spec.ts` 4); `e2e/search-session.spec.ts` and
`e2e/searching-indicator.spec.ts` are gone.

Shorthand:

- **Journey: finds** = `e2e/search.spec.ts` › `searching from the home page finds the documents, the address bar follows the Query, and Back leaves Search`
- **Journey: fails** = `e2e/search.spec.ts` › `a shared link to a search that fails says so with Retry, and once searches work again Retry shows the results`
- **Journey: shared link** = `e2e/search.spec.ts` › `with JavaScript disabled › opening a shared link to /search?q=report shows the Query and its results`
- **DocumentSearch** = `src/widgets/DocumentSearch.stories.tsx` (storybook project of `pnpm test`)
- **useSearch** = `src/hooks/useSearch.test.tsx` › `useSearch` (unit project of `pnpm test`)

New in this change: DocumentSearch `AsksForAQueryAgainWhenTheBoxIsCleared`, `SaysItIsSearchingInPlaceOfNoResults`,
`ShowsThePromptWhenTheBoxIsClearedWhileSearching`, the empty-status check in `ShowsTheResultsForTheQuery`, and
useSearch `starts from results the host preloaded, as a server-rendered page does, without "searching"` and
`keeps showing a failure the host preloaded, as a server-rendered page does, until Retry`.

## Kept as journeys

| Before | Now |
| --- | --- |
| S1 typing "policy" shows … every matching document with its title, type and snippet | Journey: finds (it now starts on home and goes on to S4, S8's address bar and SS1) |
| S6 with JavaScript disabled › opening /search?q=report shows the matching results | Journey: shared link |
| S11 once searches work again, clicking Retry shows the results for "policy" | Journey: fails |
| SS2 opening /search?q=policy while the search service fails shows the failure and Retry, with "policy" in the box | Journey: fails (it opens the shared link while searches fail: the server renders the failure, with "policy" in the box) |
| M1, M3, M4, M5, M6, M7 | Unchanged in `e2e/manifest.spec.ts` |
| N1, N2, N3, N4 | Unchanged in `e2e/not-found.spec.ts` |

## Removed

| Removed e2e test | Now checked by |
| --- | --- |
| S1's title, type and snippet of each result | `src/components/SearchResults.stories.tsx` › `ShowsTitleTypeAndSnippetOfEachDocument`; DocumentSearch › `ShowsTheResultsForTheQuery` (Journey: finds still checks the first result's snippet) |
| S2 typing "POLICY" shows the same results | `src/server/search.server.test.ts` › `matchDocuments` › `finds the same documents whatever the query's case` |
| S3 typing "report" quickly shows matches for "report", not for a partial word | useSearch › `searches only for the last Query when typed quickly` (one search and one host update, for "report"); useSearch › `searches after a short pause, and tells the host the new Query` |
| S4 the address bar shows /search?q=policy after searching for "policy" | Journey: finds (`?q=policy`); DocumentSearch › `TellsTheHostTheNewQuery` |
| S5 opening /search?q=policy shows "policy" in the box and its results already showing | DocumentSearch › `ShowsTheResultsForTheQuery` (starting Query in the box, its results); useSearch › `shows the results for the starting Query`; the server render of a link: Journey: shared link |
| S7 /search with no query shows "Search the documents" and no results | DocumentSearch › `AsksForAQueryWhenThereIsNone` |
| S8 clearing the box after searching "policy" shows the prompt again, with the address bar at /search | DocumentSearch › `AsksForAQueryAgainWhenTheBoxIsCleared` (new); useSearch › `shows the prompt for an empty Query, without searching`; the address bar at `/search`: Journey: finds |
| S9 searching "zzzz" shows No results for "zzzz" | DocumentSearch › `SaysWhenNothingMatches`; useSearch › `says when nothing matches` |
| S10 while searches are forced to fail, searching "policy" shows "Search failed, try again" with a Retry button | DocumentSearch › `SaysWhenTheSearchFailedAndOffersRetry`; useSearch › `says at once when the search failed, and Retry runs it again`; the failed state and Retry in the app: Journey: fails |
| SS1 pressing Back after searching leaves the Search page | Journey: finds (Back from `/search` after three Queries lands on home) |
| SS3 a shared link to a failing search keeps showing the failure once the page loads, until Retry | useSearch › `keeps showing a failure the host preloaded, as a server-rendered page does, until Retry` (new; fails when `retryOnMount` is not `false`); useSearch › `keeps showing a failure when the user returns to the window, until Retry`; the failure the server rendered, then Retry, in the app: Journey: fails |
| SS4 with JavaScript disabled › opening /search?q=policy while the search service fails shows the failure and Retry | useSearch › `keeps showing a failure the host preloaded, as a server-rendered page does, until Retry` (new: a preloaded failure is the failed state); DocumentSearch › `SaysWhenTheSearchFailedAndOffersRetry` (how the failed state looks); the server render of a failing link (the loader keeps the failure rather than throwing): Journey: fails, with JavaScript on; the server render without JavaScript: Journey: shared link, for results |
| I1 changing the query with results on screen shows "Searching…" in place of them, until the new results show | DocumentSearch › `SaysItIsSearchingInPlaceOfEarlierResults`; useSearch › `is searching in place of earlier results` (then the new results) |
| I2 returning to an earlier query shows its results straight away, with no "Searching…" | useSearch › `shows the cached results for a Query it returns to at once, while it searches again` |
| I3 typing from the prompt shows "Searching…" in place of the prompt, until the results show | DocumentSearch › `SaysItIsSearchingInPlaceOfThePrompt`; DocumentSearch › `AsksForAQueryWhenThereIsNone` (then the results) |
| I4 searching after no matches shows "Searching…" in place of the no-results message, until the results show | DocumentSearch › `SaysItIsSearchingInPlaceOfNoResults` (new); DocumentSearch › `SaysWhenNothingMatches` (then the results) |
| I5 clicking Retry shows "Searching…" in place of the failure, until the outcome shows | useSearch › `is searching in place of the failure while Retry runs, even after earlier results`; useSearch › `is searching in place of the failure while Retry runs, when the failed Query had cached results`; `src/features/searchState.test.ts` › `is searching until the Query has a result` |
| I6 a running search is announced to screen readers as "Searching…", in a status that is there before it starts | DocumentSearch › `SaysItIsSearchingInPlaceOfThePrompt` and `SaysItIsSearchingInPlaceOfEarlierResults` (both take the empty `status` before typing, then see that same element say "Searching…") |
| I7 clearing the box while a search runs shows the prompt, with no "Searching…" | DocumentSearch › `ShowsThePromptWhenTheBoxIsClearedWhileSearching` (new) |
| I8 opening /search?q=policy shows the server-rendered results, with no "Searching…" once the page loads | useSearch › `starts from results the host preloaded, as a server-rendered page does, without "searching"` (new) |
| I9 with search.slow off, the results show as soon as they arrive | `src/server/search.server.test.ts` › `searchAnswer` › `takes no time while search.slow is off`; DocumentSearch › `ShowsTheResultsForTheQuery` (status empty once results show) |
| M2 the nav and the home cards link to /search and /assistant | `src/widgets/AvailableFeaturesNav.stories.tsx` and `src/widgets/AvailableFeaturesCards.stories.tsx` › `AllFeaturesAvailable` (each link goes to its feature's Address); `src/app/addresses.test.ts` › `Search is the Search page`, `Assistant is the Assistant page`; and following the links: M3, M7, Journey: finds |

None unmapped.
