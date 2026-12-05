# 05: Switched-off features redirect home

**User value:** a user who follows a link to a feature that is switched off lands on the home page, not on a
broken or blank page.

**Blocked by:** 04-manifest-drives-nav-and-home

## User Stories

**As a** user, **I want** links to unavailable features to take me home, **so that** I am never stuck on a page I
can't use.

Scenario: Opening a switched-off feature
Given the app is started with `FEATURES=search`
When the user opens `/assistant` directly
Then they land on the home page, which shows only the Search card
And no message about the redirect is shown

Scenario: Query string doesn't matter
Given the app is started with `FEATURES=assistant`
When the user opens `/search?q=policy` directly
Then they land on the home page

Scenario: Available features still open
Given the app is started with `FEATURES=search`
When the user opens `/search` directly
Then the Search page opens

Scenario: Redirect happens on the server
Given the app is started with `FEATURES=search`
When the user opens `/assistant` with JavaScript disabled
Then they still land on the home page

## Manual Test Steps

1. Run `FEATURES=search task dev` and open `/assistant` → the address bar shows `/`, the home page shows only
   Search, and there is no toast or message.
2. Open `/search` → the Search page opens.
3. Restart with `FEATURES=assistant task dev` and open `/search?q=policy` → lands on `/`.
4. Disable JavaScript and open `/assistant` while Assistant is off → lands on `/`.

## Decisions

- A switched-off feature redirects silently to home. There is no toast and no "not available" page.
- The redirect uses the feature id each page declares, checked against the Manifest.
