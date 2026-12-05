# 01: E2E suite pins today's behaviour

**User value:** a developer can run one command and see every route's main experience, including every Search
scenario, checked in a real browser, so a change that breaks what users see is caught before it ships.

**Blocked by:** None

## User Stories

**As a** developer, **I want** the app's main experiences checked end to end in a real browser, **so that** I can
change how the app is built and know users see no difference.

Scenario: One command runs the suite
Given the repo is checked out and its dependencies are installed
When the developer runs `task e2e`
Then the app starts by itself, every end-to-end test runs in a browser, and the run reports each test passing

Scenario: Search, as in foundations ticket 06
Given the suite is running
When it exercises the Search page
Then it checks each of these, failing if any differs:
And typing "policy" shows, after a short pause, every matching document with its title, type and snippet
And typing "POLICY" shows the same results
And typing "report" quickly shows matches for "report", not for a partial word
And the address bar shows `/search?q=policy` after searching for "policy"
And opening `/search?q=policy` shows "policy" in the box and its results already showing
And opening `/search?q=report` with JavaScript disabled shows the matching results

Scenario: Search states, as in foundations ticket 07
Given the suite is running
When it exercises the Search page
Then it checks each of these, failing if any differs:
And `/search` with no query shows "Search the documents" and no results
And clearing the box after searching "policy" shows the prompt again, with the address bar at `/search`
And searching "zzzz" shows "No results for "zzzz""
And, while searches are forced to fail, searching "policy" shows "Search failed, try again" with a Retry button
And once searches work again, clicking Retry shows the results for "policy"

Scenario: Home and nav follow the Manifest, as in foundations ticket 04
Given the suite is running
When it opens `/` with every feature available
Then it checks that the nav and the home page show Search and Assistant, and each card opens its page
And when it opens `/` with only Search available, it checks that only Search shows, in the nav and on home

Scenario: Switched-off features go home, as in foundations ticket 05
Given only Search is available
When the suite opens `/assistant`
Then it checks that the home page shows, with only the Search card
And with only Assistant available, opening `/search?q=policy` lands on the home page

Scenario: The Assistant page opens
Given every feature is available
When the suite opens Assistant from the nav
Then it checks that the Assistant page shows its title

Scenario: A broken experience fails the run
Given a change that breaks one of the experiences above
When the developer runs `task e2e`
Then the run fails and names the test that broke

Scenario: Check runs the suite when it matters
Given a change touches the app or pages layer
When the developer runs `task check`
Then the end-to-end suite runs as part of the check
And a change that touches neither layer is checked without it

Scenario: The quick test run stays quick
Given any change
When the developer runs `task test`
Then the end-to-end suite does not run

## Manual Test Steps

1. Run `task e2e` → the app starts by itself, and every test passes: Search (tickets 06 and 07), home and nav,
   switched-off redirects and the Assistant page.
2. Check that no `.search-fails` file is left in the repo root after the run → there is none.
3. Temporarily change the "No results for" text in the Search widget and run `task e2e` → the run fails and names
   the no-results test. Undo the change.
4. Temporarily make the Search route ignore `q` on load and run `task e2e` → the reload and
   JavaScript-disabled tests fail. Undo the change.
5. Touch a file in `src/pages/` and run `task check` → the end-to-end suite runs. Touch only a file in
   `src/core/` instead → it does not.
6. Run `task test` → the end-to-end suite does not run.

## Decisions

- This slice pins today's behaviour; the next slice must keep the suite green without changing a test.
- Runner: `@playwright/test`, with its own `webServer` start-up and JavaScript-disabled browser contexts.
- Specs live in a top-level `e2e/` folder, outside the layers.
- The suite runs against `vite dev` on its own port, not a production build.
- Tests run one at a time, because the `.search-fails` flag file affects the whole server; tests create and delete
  it to force failures, so the documented switch is itself tested.
- A second server, started with `FEATURES=search` (and one with `FEATURES=assistant`, or an equivalent), covers
  the Manifest and switched-off-feature tests.
- Coverage: every Search scenario of foundations tickets 06 and 07, home and nav (04), switched-off redirects (05)
  and the Assistant page. App-shell internals (01–03) are out of scope.
- `task e2e` runs the suite; `task check` runs it when the app or pages layer is touched; `task test` does not.
