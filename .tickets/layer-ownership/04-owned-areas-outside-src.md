# 04: Owned areas outside src

**User value:** the files that define the rules, and the end-to-end suite, have owners and checks like any Layer, and
a change that could break every Layer runs every check.

**Blocked by:** 03-every-file-belongs-to-a-layer

## User Stories

**As the** owner of the rules, **I want** the guard files treated as one owned area, **so that** a change to the rules
themselves never passes as "no layers touched".

**As a** Layer owner, **I want** every check to run when core, shared or the guard files change, **so that** a change
everyone depends on is checked against everyone.

**As the** owner of the end-to-end suite, **I want** it to import nothing from the app, **so that** it tests the app as
a user meets it, and app owners can refactor without breaking it.

Scenario: A guard file change runs everything
Given a change to any guard file: the boundaries rules, the Taskfile, the TypeScript, ESLint, Vite, Vitest, Playwright
or Storybook config, `package.json` or the lockfile, the repo-root tests, or `.claude/settings.json`
When the developer runs `task check`
Then it reports the guard area as touched
And it runs every Layer's check, then the end-to-end suite

Scenario: A core or shared change runs everything
Given a change only in core, or only in shared
When the developer runs `task check`
Then it runs every Layer's check, then the end-to-end suite

Scenario: Any other Layer runs its own check
Given a change only in hooks
When the developer runs `task check`
Then it runs only the hooks check, and no end-to-end suite, as before

Scenario: The end-to-end suite may not import the app
Given a spec in `e2e/` that imports from `src/`
When the developer runs `task boundaries`
Then it fails, saying the end-to-end suite may import nothing from the app

Scenario: An e2e change runs the suite
Given a change only in `e2e/`
When the developer runs `task check`
Then it runs the end-to-end suite

## Manual Test Steps

1. On a branch, edit a comment in `.dependency-cruiser.cjs` → `task check` reports guard touched, runs every
   `check:<layer>`, then e2e.
2. Edit a comment in a core file only → every Layer's check, then e2e.
3. Edit a comment in a hook only → only `check:hooks`, no e2e.
4. Edit a comment in an e2e spec only → e2e runs.
5. Add `import type { Manifest } from '../src/core/manifest'` to an e2e spec → `task boundaries` fails. Revert.
6. `pnpm vitest run check.test.ts boundaries.test.ts` → the new cases pass.

## Decisions

- Guard files are one owned area: the boundaries rules, Taskfile, tsconfig, ESLint, Vite, Vitest, Playwright and
  Storybook config, `package.json` and the lockfile, the repo-root tests, and `.claude/settings.json` (it guards the
  Together key since assistant-engine 07).
- A change to core, shared or guard runs every Layer's check and the end-to-end suite.
- `e2e/` is its own owned area and may import nothing from `src/`.
- `model-comparison/` gets its rule (core and engines only) in 11-engines-layer, once engines exists.
