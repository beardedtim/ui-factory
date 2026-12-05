# 01: Suite statistics

**User value:** the developer and agents see, at the end of every end-to-end run, where its time went, so today's
baseline is measured and every later ticket of this epic shows what it saved.

**Blocked by:** None

## User Stories

**As a** developer or agent running `task e2e`, **I want** each run to end with pretty-printed statistics, **so that**
I can see what makes the suite slow without timing it by hand.

Scenario: A run ends with its statistics
Given the suite has run to the end
When the developer reads the end of its output
Then they see a pretty-printed table with the run's total time
And the time it took before the first spec started (building and starting the servers)
And the time of each spec file, slowest first
And the 10 slowest tests, each with its spec file and its time

Scenario: A failing run still prints its statistics
Given a test in the suite fails
When the run ends
Then the statistics are printed as for a passing run, after the failures

Scenario: Nothing is enforced
Given a test or the whole run is slower than ever before
When the run ends
Then the statistics show it, and the run passes or fails only on its tests

Scenario: Running part of the suite
Given the developer runs one spec file (`task e2e -- e2e/search.spec.ts`)
When the run ends
Then the statistics cover only that spec file's tests

## Manual Test Steps

1. Run `task e2e` (only when no other run in this worktree is using its ports) → the output ends with a table: total
   time, time to start, each spec file's time slowest first, and the 10 slowest tests.
2. Record the numbers in the verification folder as the epic's baseline.
3. Make one test fail on purpose (locally, not committed) and run its spec file → the failure is reported, then the
   statistics for that one spec file.

## Decisions

- No time limit, per test or for the run: statistics only, for now.
- Statistics are pretty-printed: total, time before the first spec, per spec file, 10 slowest tests.
- This ticket comes first so every later ticket can report its gain against the baseline.
