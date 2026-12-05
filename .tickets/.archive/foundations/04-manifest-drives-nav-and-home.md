# 04: Manifest drives the nav and home

**User value:** the app shows only the features the BFF says are available, both in the nav and as cards on the
home page.

**Blocked by:** 02-layer-boundaries-enforced

## User Stories

**As a** user, **I want** to see only the features I can use, **so that** I never click into something that isn't
there.

Scenario: All features available
Given the Manifest lists search and assistant
When the user opens `/`
Then the nav shows Search and Assistant
And the home page shows a card for each, and each card links to its page

Scenario: One feature available
Given the app is started with `FEATURES=search`
When the user opens `/`
Then the nav and the home page show only Search

Scenario: No features available
Given the Manifest lists no features
When the user opens `/`
Then the nav shows no feature links
And the home page says "No features are available"

Scenario: Placeholder pages
Given the Manifest lists search and assistant
When the user opens Search or Assistant from the nav
Then they see that page's title, and nothing more yet

Scenario: Manifest fails to load
Given the BFF cannot serve the Manifest
When the user opens any page
Then they see a full-page "Couldn't load the app" message with a Retry button, and no nav
And clicking Retry loads the app once the Manifest is available again

Scenario: Rendered on the server
Given the Manifest lists search
When the user opens `/` with JavaScript disabled
Then the nav and the home page still show Search

## Manual Test Steps

1. Run `task dev` and open `/` → the nav shows Search and Assistant, and the home page shows two cards.
2. Click each card → the Search and Assistant pages open, each showing only its title.
3. Restart with `FEATURES=search task dev` → only Search shows, in the nav and on home.
4. Restart with `FEATURES= task dev` (empty) → home says "No features are available" and the nav has no feature
   links.
5. Make the Manifest fail (for example by pointing the fixture at a missing file) and reload → a full-page
   "Couldn't load the app" message with a Retry button. Restore the fixture and click Retry → the app loads.
6. Disable JavaScript and reload `/` → the nav and cards are still there.
7. Run `task boundaries` → passes.

## Decisions

- The Manifest is a flat list of feature ids, for example `["search", "assistant"]`. Each page declares the
  feature id it needs.
- The BFF is a TanStack server function in the features layer, served from a fixture file. The `FEATURES` env
  var (a comma-separated list) overrides the fixture.
- The Manifest type lives in core. Features exposes `getManifest()` so a real API can replace the fixture by
  changing only features.
- The Manifest loads once per page load, server-side, in the root route, and reaches the UI through a
  `useManifest` hook.
- If the Manifest is missing, the app does not guess which features are on: it shows the full-page error with
  Retry.
- The Assistant page is a placeholder in this epic.
- Components and widgets added here have Storybook stories. Widget stories mock the hooks layer.
