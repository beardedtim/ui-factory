# 03: The shell in the new shape

**User value:** a person can read everything that belongs to no feature, the header, the nav, the home page and the
wiring, in one folder under the same five roles.

**Blocked by:** `02-search-in-the-new-shape`

**Prototype:** None

## User Stories

**As a** person reading the code, **I want** the code that belongs to no feature in one folder with roles, **so that**
there is no folder left where the rules need exceptions.

Scenario: One folder for the shell
Given the repo after this ticket
When I open the shell's folder under `src/`
Then I find the header, the nav, the feature cards, the home page, the not-found page, the Manifest, the Addresses,
the Dev switches, the router, the routes and the server's wiring, each file named for its role

Scenario: The wiring is the one place that reads settings
Given the shell's edge files
When I look for where settings are read and the real outside is chosen
Then I find it there, and in no logic, session, view or page

Scenario: The one provider lives here
Given the shell
When I look for what hands Sessions the real outside in the app
Then I find one provider, the same one stories fill with Fakes

**As a** product person, **I want** the shell's screens as stories, **so that** I can restyle the header, nav and home
page like any feature.

Scenario: Shell stories
Given Storybook is open
When I open the shell's stories
Then I see view stories for the header, nav links, feature cards and not-found, and a page story for the home page
showing the features its fake Manifest allows

**As a** user of the app, **I want** the shell to behave exactly as before.

Scenario: The app is unchanged
Given the app is running
When I open the home page, follow the nav, open an unknown address, and open a feature the Manifest leaves out
Then everything looks and behaves as it did before this ticket

Scenario: The build modes are unchanged
Given the e2e and production builds
When they are built and started
Then the Dev switches, the scripted assistant and the required Engine behave as ADR 0007 says

## Manual Test Steps

1. Open the shell's folder → every file name ends in a role; `src/shared` is gone, or holds only what the Assistant
   still uses until ticket 04.
2. Run `task dev`, open `/` → the header, nav and one card per feature show; open `/nope` → the not-found page.
3. Run `FEATURES=search task dev` → only Search is in the nav and cards; `/assistant` is refused as before.
4. Run `pnpm storybook` → the shell's view stories and the home page story show.
5. Run `task check` with `e2e/` unedited → it passes, the build-mode and Together key tests included.

## Decisions

- The shell is one more feature folder under the same five roles; no `shared` or `core` folder remains once the
  Assistant has moved.
- Only edge files use the Framework, read settings, or choose Adapters; the Together key rules (ADR 0005) and the
  build modes (ADR 0007) are unchanged.
- The Manifest and the Addresses reach pages as Sessions or props like anything else.
- Nothing a user sees changes: the end-to-end journeys pass unedited.
- Settled while building: the shell is `src/shell/`. The routes are plain data there (`routes.edge.ts`, the router's
  virtual file route config), so every route file is an edge file wherever it lives and Search's route file is its
  own; the Assistant's routes stay in `src/app/routes/`, taken in as they are, until tickets 04 and 05
  ([ADR 0012](../../.docs/adr/0012-features-by-folder-files-by-role.md)).
- The one provider is `Outside` (`outside.session.tsx`): the Manifest, the Addresses and Search's search. The nav
  and the cards are Views fed by one Session (`useFeatureLinks`), in two pages: `AppShell` and `HomePage`. The
  `withAddresses` and `withManifest` decorators are gone: the one decorator fills `Outside` with Fakes.
- `src/app` keeps only the Assistant's routes and API address; `src/server`, `src/infrastructure` and `src/shared`
  are gone (their Layer rules stay until ticket 07, with the tests that prove them), and `src/core`, `src/hooks`,
  `src/components`, `src/widgets` and `src/pages` hold only what the Assistant still uses.
