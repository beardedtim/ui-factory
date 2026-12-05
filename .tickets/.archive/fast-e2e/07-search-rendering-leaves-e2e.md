# 07: Search rendering leaves the end-to-end suite

**User value:** how search looks at each moment is checked by stories and hook tests in seconds, and the end-to-end
suite keeps only search's full user journeys, so it is shorter and faster with no less confidence.

**Blocked by:** 03-dev-switches-from-config

## User Stories

**As a** developer, **I want** every check of how search looks (the searching indicator, the wait after typing, the
results and empty states, what a Search session keeps) to be a story or hook test, **so that** I learn of a break in
seconds, not minutes.

**As a** reviewer, **I want** each removed end-to-end scenario to have its new home in the same change, **so that** no
behaviour loses its test.

Scenario: Rendering is checked below the end-to-end suite
When the developer runs `task test`
Then stories or hook tests check: the searching indicator and when it shows, waiting until typing stops, results and no
results, and the failed state with its Retry

Scenario: The end-to-end suite keeps the journeys
When the developer reads the search, Search session, searching indicator, Manifest and not-found spec files
Then they hold only full user journeys: searching on `/search` and finding a document, a search that fails and its
Retry, what each Manifest shows, and a page that is not found

Scenario: Nothing is lost
Given the list of search end-to-end scenarios before this change
When the reviewer checks each removed one
Then a story or hook test in the same change checks the same behaviour

## Manual Test Steps

1. Before the change, list every search, Search session, searching indicator, Manifest and not-found e2e test and what
   it checks; record the list in the verification folder.
2. After the change, map each removed test to its story or hook test → none is unmapped.
3. Break the searching indicator on purpose (locally) → `task test` fails within seconds; revert.
4. `task e2e` → passes; the statistics show fewer tests and a lower total than before this ticket.

## Decisions

- The end-to-end suite holds only full user journeys; how something looks, or what one piece does moment to moment,
  belongs in stories or hook tests.
- Each removed e2e test and its replacement land in the same change.
