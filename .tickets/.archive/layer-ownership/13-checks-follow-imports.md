# 13: Checks follow the imports

**User value:** a change runs the checks of its own Layer and of the Layers that import it, no more and no fewer: a
UI-side change never waits for server tests, and a change to the hooks can no longer break the widgets unnoticed.

**Blocked by:** None (start once the fast-e2e epic has landed, since both change `task check`)

## User Stories

**As a** UI-side person's agent, **I want** a change to a component to run only the checks it could break, **so
that** I know quickly whether it is OK.

**As the** engineer, **I want** a change to the hooks or features to run the stories of the widgets and pages built
on them, **so that** I cannot break the UI side without `task check` saying so.

Scenario: A components change runs the Layers built on components
Given a change to a file in components only
When the developer runs `task check`
Then it runs the checks of components, widgets, pages and app
And it runs no check of the server, clients, features or hooks, and not the end-to-end suite

Scenario: A hooks change reaches the UI side
Given a change to a file in hooks only
When the developer runs `task check`
Then it runs the checks of hooks, widgets, pages and app

Scenario: A hooks change that breaks a widget is caught
Given a change to a hook that makes a widget's story fail
When the developer runs `task check`
Then it fails, naming the widget's story

Scenario: A server change stays on the hard side
Given a change to a file in the server only
When the developer runs `task check`
Then it runs the checks of the server and of each Layer that may import it
And it runs no check of components, widgets or pages

Scenario: Core, shared and the Guard files still run everything
Given a change to core, shared or a Guard file
When the developer runs `task check`
Then it runs every Layer's check, then the end-to-end suite, as before

Scenario: The end-to-end suite runs as before
Given a change that touches app, pages or `e2e/` themselves
When the developer runs `task check`
Then the end-to-end suite runs after the Layer checks
And a change that only reaches app or pages through an import does not run it

Scenario: One list of who imports whom
Given a developer lets a Layer import one more Layer in the boundaries rules
When they change the Layer it now imports and run `task check`
Then the importing Layer's check runs too, with no other file edited

## Manual Test Steps

1. Add a comment to a file in `src/components`, `task check` → "Touched areas: components"; the checks of
   components, widgets, pages and app run; no server check, no end-to-end suite. Revert.
2. Add a comment to a file in `src/hooks`, `task check` → the checks of hooks, widgets, pages and app run. Revert.
3. In `src/hooks/useSearch.tsx`, make the hook always report a failed search, `task check` → fails in a widgets or
   pages story. Revert.
4. Add a comment to a file in `src/server`, `task check` → the server's check and those of the Layers that may
   import it; nothing from components, widgets or pages. Revert.
5. Add a comment to a file in `src/core`, `task check` → every Layer's check, then the end-to-end suite. Revert.
6. Add a comment to a file in `src/pages`, `task check` → the checks of pages and app, then the end-to-end suite.
   Revert.
7. In `.dependency-cruiser.cjs`, let pages import components; `task check` runs everything (a Guard file). Commit
   that on a scratch branch as its base, add a comment in components → the same Layers as step 1. Delete the branch.
8. Read ADR 0006 → its paragraph on what `task check` runs says this.

## Decisions

- A change runs its own Layer's check and that of every Layer that may import it, directly or through another
  Layer, read from the one list in the boundaries rules (types-only imports count).
- App may import every Layer, so its own check runs with every change; it is small, and proves the wiring.
- The end-to-end suite runs only when app, pages or `e2e/` are themselves touched, or core, shared or the Guard files
  are: never because an import reached app or pages.
- Record it in ADR 0006.
