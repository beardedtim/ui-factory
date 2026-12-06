# Dev switches come from env vars and from each request's cookies, never from a file

The Dev switches were a file, `config/dev.yaml` (or the one `DEV_SWITCHES_FILE` named), read on every request. A
switch left on could be committed, and a switch the end-to-end suite turned on reached every test on every server, so
the suite had to run one test at a time and reset the file after each spec. Now there is no file:

- **For the developer**, each switch has an env var that turns it on for every request when the app starts:
  `SEARCH_FAILS`, `SEARCH_SLOW`, `ASSISTANT_FAILS`, `ASSISTANT_SLOW`, `ASSISTANT_DROPS`, `DOCUMENTS_FAILS` (on unless unset, empty, `0`
  or `false`), e.g. `SEARCH_SLOW=1 task dev`.
- **For an end-to-end test**, a request turns on the switches its cookies name, `dev-switch.<switch>=on`, for itself
  only. A test sets them in its own browser context (`setDevSwitch(page, 'search.fails', true)` in
  `e2e/devSwitches.ts`), so another test, in another context, never sees them, even on the same server at the same
  time. A request's switches add to the env vars'.
- **The slow switches' paces** are env vars too: `ASSISTANT_SLOW_EVENT_MS` (before each Event, 300 by default),
  `ASSISTANT_SLOW_STEP_MS` (before a Step's end, 1500) and `SEARCH_SLOW_MS` (each search, 2000). `task dev` keeps the
  defaults; `.env.e2e` sets short ones, which the suite's servers are given.

The shell's wiring (`src/shell/wiring.server.edge.ts`) reads the request being answered with the framework's `getRequest()`, so the
server's logic is unchanged: it is still given the Dev switches of the request, now from the env vars and
that request. As [ADR 0007](./0007-env-file-per-build-mode.md) says, a production build has none: it gives every
switch off, whatever the env vars or cookies, and the code that reads them is not in the build.

## Why a cookie

A cookie is the one thing a browser sends with every request to the app by itself: the page load the server renders,
the server functions' fetches, and the Assistant API's streaming requests. Cookies ignore the port, so it reaches all
the suite's servers on `localhost`, and as `fetch` sends cookies only to its own origin, a fake Assistant API on another
origin sees neither it nor a CORS preflight.

## Considered Options

- **A request header** (Playwright's `extraHTTPHeaders`): dropped. A custom header on a cross-origin fetch makes the
  browser ask a CORS preflight, which the fake other Assistant API of the suite does not answer.
- **A query parameter**: dropped. The app's own fetches would have to pass it on, so the app would know about tests.
- **A switches file per test**: dropped. The server cannot tell which test a request comes from without the request
  saying so, and then the request may as well carry the switches.
