# 04: The suite runs on the e2e build, on free ports

**User value:** agents in different worktrees run `task e2e` side by side without choosing ports, and every run's
pages load from one build instead of four `vite dev` servers compiling on first request.

**Blocked by:** 02-env-files-per-build-mode

## User Stories

**As an** agent in a worktree, **I want** the suite to pick its own free ports every run, **so that** I can run it
while another agent runs it elsewhere, with no lock and no `e2e/.ports` file.

**As a** developer or agent, **I want** the suite to build the app once per run for e2e and start its servers from that
build, **so that** pages load fast and the suite tests what was just built.

Scenario: Built once per run
Given the source has changed since the last run
When the developer runs `task e2e`
Then the suite builds the app with the e2e mode first, and tests the change

Scenario: The servers start from the build
When the suite runs
Then each Manifest's server (search and assistant, search only, assistant only, and the one with the other assistant)
starts from the same e2e build

Scenario: Two runs side by side
Given an agent is running `task e2e` in one worktree
When another agent runs `task e2e` in another worktree
Then both pass, each on its own free ports

Scenario: The other assistant on a free port
Given two spec files that need the other assistant run in the same run
When each starts the other assistant
Then each gets a free port, and they do not collide

Scenario: No ports file
When the developer looks for `e2e/.ports`
Then the suite neither reads nor needs it

## Manual Test Steps

1. Change a visible text in the app (locally), run `task e2e` → the build runs first, and the test that sees that text
   fails; revert.
2. `task e2e` → every test passes; the statistics show the build and start time, and page-heavy tests faster than the
   baseline.
3. Run `task e2e` in two worktrees at the same moment → both pass.
4. While a run is going, list the listening ports → they are free ports the run chose, not a fixed 3200–3204.

## Decisions

- The suite builds fresh every run, with `--mode e2e` and `.env.e2e`; no reuse of earlier builds.
- The suite picks free ports itself every run, the other assistant's included; `e2e/.ports` and the fixed base go away.
- Losing e2e coverage of the `vite dev` setup is accepted.
