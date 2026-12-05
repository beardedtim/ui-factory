# 05: The suite runs in parallel

**User value:** the suite's tests run several at a time, so a run takes a fraction of its one-at-a-time time, while
leaving room for other agents on the same machine.

**Blocked by:** 03-dev-switches-from-config, 04-suite-runs-on-the-e2e-build

## User Stories

**As a** developer or agent, **I want** the suite to run up to 4 tests at once, **so that** it is fast without taking
the whole machine from other agents.

**As an** end-to-end test, **I want** to see only the Conversations I made, **so that** tests running beside me cannot
change what I check.

Scenario: Up to 4 at once
When the developer runs `task e2e`
Then the suite runs with up to 4 workers, fewer on a machine with fewer cores

Scenario: A test finds its own Conversations
Given other tests are asking Questions, renaming and deleting Conversations at the same time
When a test checks History, renames or deletes
Then it acts on and checks only the Conversations it made, found by its own Question or title

Scenario: Stable when run again and again
When the developer runs `task e2e` five times in a row
Then every run passes

Scenario: The app has no test-only store code
When the developer reads the Conversation store
Then it has no reset, namespace or other code only for tests

## Manual Test Steps

1. `task e2e` → every test passes; the output says it runs with up to 4 workers; the statistics' total is far below
   the baseline from ticket 01.
2. Run `task e2e` 5 times in a row → all 5 pass. Record each total.
3. Run `task e2e` in two worktrees at once → both pass.
4. Read the History, rename and delete specs → no test relies on being the newest Conversation unless it made it.

## Decisions

- Up to 4 workers, since other agents may be running on the same machine.
- Tests use only the Conversations they made; the app gets no test-only reset or namespace.
