# 01: `task check` runs everything

**User value:** anyone can run one command and know every check ran, with no touched-area logic to trust.

**Blocked by:** None

**Prototype:** None

## User Stories

**As a** person handing work over, **I want** `task check` to run every check every time, **so that** a pass means
the same thing whatever I changed.

Scenario: A change to one file runs the lot
Given a branch that changes one component
When I run `task check`
Then I see lint, boundaries, every unit test, every story and the end-to-end suite run
And the output never says which areas were touched

Scenario: Nothing changed
Given a branch with no changes against main
When I run `task check`
Then I see the same checks run as for any other change

Scenario: A check fails
Given a branch with a failing unit test
When I run `task check`
Then it fails and I see the failing test's name

Scenario: The Together key stays out
Given any branch
When I run `task check`
Then no check is given the Together key or the Together engine

Scenario: No main branch
Given a clone with no main branch
When I run `task check`
Then it still runs every check, since it no longer compares against main

**As a** person reading the repo, **I want** the check to be short, **so that** I can read what it does in one look.

Scenario: The check's own tests are gone
Given the repo after this ticket
When I look for the tests of which Layer checks run for which change
Then there are none, because nothing chooses any more

## Manual Test Steps

1. Change the text of one component and run `task check` → lint, boundaries, the unit tests, the stories and the
   end-to-end suite all run, in that order, and pass.
2. Break one unit test and run `task check` → it fails, naming the test.
3. Run `task --list` → `check` is described as running everything; no `check:<layer>` tasks are listed.
4. Open the README's Develop section → it describes the same thing in one or two sentences.

## Decisions

- `task check` runs lint, boundaries, every unit test, every story and the end-to-end suite, every time.
- The unit tests under `src/` take about 6 seconds, so choosing among them saved seconds and cost 450 lines of tests.
- When the full run gets too slow, selection comes back, shaped by what was slow.
- The Together key rules (ADR 0005) are unchanged.
