# 08: Unknown URLs show Page not found

**User value:** a user who opens an address that doesn't exist sees a clear "Page not found" page with a way
home, and the browser tab shows the app's icon.

**Blocked by:** None

## User Stories

**As a** user, **I want** a mistyped or stale link to tell me the page doesn't exist, **so that** I know what
happened and can get back to the app.

Scenario: Opening an unknown address
Given the app is running
When the user opens `/no-such-page` directly
Then they see a "Page not found" heading and the line "There's nothing at this address."
And the header and nav are still shown
And the server answers with status 404

Scenario: Unknown address under a known feature
Given the app is started with `FEATURES=search`
When the user opens `/search/anything`
Then they see the "Page not found" page

Scenario: Going home
Given the user is on the "Page not found" page
When they click "Go home"
Then the home page opens

Scenario: The tab has an icon
Given the app is running
When the user opens any page
Then the browser tab shows the app's icon
And running `task dev` logs no warning about a missing not-found component

## Manual Test Steps

1. Run `task dev` and open `/` → the tab shows an icon, and the terminal shows no TanStack Router warning about
   `notFoundComponent`.
2. Open `/no-such-page` → "Page not found", "There's nothing at this address." and a "Go home" link, under the
   normal header and nav.
3. Run `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/no-such-page` → prints `404`.
4. Open `/search/anything` → the same "Page not found" page.
5. Click "Go home" → the home page opens.

## Decisions

- An unknown address shows a "Page not found" page. It does not redirect home, unlike a switched-off feature
  (see 05-switched-off-features-redirect-home).
- The page keeps the app's header and nav, and offers a "Go home" link.
- The server answers an unknown address with HTTP 404.
- The app ships a simple placeholder favicon, so browsers stop requesting a missing `/favicon.ico`.
- Wording: heading "Page not found", line "There's nothing at this address.", link "Go home".
