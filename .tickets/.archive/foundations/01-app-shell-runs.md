# 01: App shell runs

**User value:** a developer can start UI Factory with one command and see the app, and every layer has a home
and a way to be tested.

**Blocked by:** None

## User Stories

**As a** developer, **I want** to start the app with one command, **so that** I can see my changes in the browser.

Scenario: Start the app
Given a fresh clone with dependencies installed
When the developer runs `task dev`
Then the app opens on `/` with a UI Factory header and an empty home page

**As a** developer, **I want** one command for tests and one for lint, **so that** I know my change is sound
without knowing which tools sit underneath.

Scenario: Run the tests
Given the app shell
When the developer runs `task test`
Then the Vitest tests and the Storybook stories run and pass

Scenario: A story is a test
Given a component story whose rendered output no longer matches what the story asserts
When the developer runs `task test`
Then the run fails and names that story

Scenario: Run lint
Given the app shell
When the developer runs `task lint`
Then lint runs and passes

**As a** developer, **I want** a folder for every layer, **so that** I always know where new code belongs.

Scenario: Layer folders exist
Given the app shell
When the developer opens `src/`
Then they see one folder per layer: core, features, hooks, components, widgets, pages and app

## Manual Test Steps

1. Run `pnpm install` then `task dev` and open the printed URL → the UI Factory header shows above an empty home
   page.
2. Run `task test` → Vitest and the Storybook stories run, and all pass.
3. Break a story's assertion and run `task test` → the run fails and names the story. Revert it.
4. Run `task lint` → passes.
5. List `src/` → core, features, hooks, components, widgets, pages and app are all present.
6. Run `task --list` → dev, test and lint are listed with descriptions.

## Decisions

- Stack: TanStack Start (SSR and server functions), TanStack Router, TanStack Query, Chakra UI, Vitest,
  Storybook and pnpm.
- go-task `Taskfile.yml` wraps the pnpm scripts. There is no GitHub Actions yet.
- Layers are top-level folders under `src/`: core → features → hooks → components → widgets → pages, with app as
  the shell and providers.
- Components and widgets are tested as Storybook stories run through Vitest (the Storybook Vitest addon).
- Core, features and custom hooks are tested in plain Vitest.
- No TanStack Store until a widget needs shared client state.
