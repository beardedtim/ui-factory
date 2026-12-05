# 05: Pages have their own tests

**User value:** the pages owner can check a change to a page without waiting for the end-to-end suite, and no Layer's
check passes by having no tests at all.

**Blocked by:** 03-every-file-belongs-to-a-layer

## User Stories

**As the** pages owner, **I want** each page's own behaviour tested in the pages Layer, **so that** `check:pages`
proves something.

**As a** Layer owner, **I want** a Layer check to fail when it finds no tests, **so that** a passing check always means
tests ran.

Scenario: The Assistant page's own behaviour is tested
When the developer runs `task check:pages`
Then it tests that History collapses to its toggle and opens again
And that the Workspace starts collapsed, and opens when the assistant opens a Widget
And that the Workspace toggle collapses and expands it

Scenario: The other pages are tested
When the developer runs `task check:pages`
Then it tests that the Home page shows a card for each available feature, the Search page searches, and the Not found
page says the page was not found

Scenario: A Layer with no tests fails its check
Given a Layer whose tests are all removed
When the developer runs that Layer's check
Then it fails, saying the Layer has no tests

Scenario: The app is unchanged
When the developer runs `task e2e`
Then it passes

## Manual Test Steps

1. `task check:pages` → runs tests for each page and passes.
2. In the Assistant page, make the Workspace start open → `task check:pages` fails. Revert.
3. Temporarily move the pages Layer's tests away → `task check:pages` fails, saying it found no tests. Restore them.
4. `task check` and `task e2e` → pass.

## Decisions

- Every Layer's check needs real tests; `--passWithNoTests` goes from every Layer check.
- Pages may use the fakes from the tests (07-assistant-api-fakes-and-contract), or the Storybook decorators in widgets,
  to give a page its data.
- A Layer with no code (only its README) has nothing to test: `task check` skips its check rather than fail it. A
  change only to a Layer's README runs none of its checks.
- core holds interfaces and contract suites, not tests of its own: `check:core` runs every test that uses core's
  contracts (07-assistant-api-fakes-and-contract), so it too fails when it finds none.
