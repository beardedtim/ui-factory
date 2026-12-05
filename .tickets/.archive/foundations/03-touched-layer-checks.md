# 03: Touched-layer checks

**User value:** a developer runs one command to find out whether their change is OK, and it runs the checks for
exactly the layers they touched. That is the hook for adding stricter checks to some layers later.

**Blocked by:** 02-layer-boundaries-enforced

## User Stories

**As a** developer, **I want** `task check` to run only the checks my change needs, **so that** layers with stricter
rules get them, and only when they are touched.

Scenario: Always-on checks
Given any change, or none at all
When the developer runs `task check`
Then lint and boundaries run first

Scenario: One layer touched
Given a change versus main that edits only files in `src/core`
When the developer runs `task check`
Then it reports that it checked the core layer
And it runs `check:core` and no other layer check

Scenario: Several layers touched
Given a change versus main that edits files in `src/hooks` and `src/widgets`
When the developer runs `task check`
Then it reports the hooks and widgets layers
And it runs `check:hooks` and `check:widgets`

Scenario: No layer touched
Given a change versus main that edits only files outside `src/`, such as a README
When the developer runs `task check`
Then it runs lint and boundaries and reports that no layers were touched

Scenario: A layer check fails
Given a touched layer whose tests fail
When the developer runs `task check`
Then the run fails and names the layer whose check failed

Scenario: Uncommitted work counts
Given edits to `src/components` that are not committed
When the developer runs `task check`
Then the components layer counts as touched

## Manual Test Steps

1. On a clean main, run `task check` → lint and boundaries run, and it reports no layers touched.
2. Edit a file in `src/core` (a comment is enough) and run `task check` → it reports core and runs `check:core`
   only.
3. Also edit a file in `src/widgets` and run `task check` → it reports core and widgets, and runs both checks.
4. Break a core test and run `task check` → fails, naming the core layer. Revert everything.
5. Run `task --list` → there is a `check:<layer>` task for every layer.

## Decisions

- Touched layers come from a diff against main that includes uncommitted changes.
- To start with, each `check:<layer>` runs that layer's own tests: Vitest for core, features and hooks, Storybook
  stories for components and widgets.
- Layers are mapped from the path prefix (`src/<layer>/`).
- `task check` is the single command that says whether a change is OK. Future CI calls it.
- `task check` also always runs the repo-root tooling tests (the boundaries and check tests), whatever changed.
