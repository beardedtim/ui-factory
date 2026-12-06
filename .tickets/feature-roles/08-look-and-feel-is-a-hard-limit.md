# 08: `/look-and-feel` is a hard limit

**User value:** a product person can trust that a look-and-feel change touched only views, pages and stories, because
a check fails when it touches anything else.

**Blocked by:** `07-the-old-layers-are-gone`

**Prototype:** None

## User Stories

**As a** product person, **I want** a look-and-feel change checked for what it touched, **so that** I never ship a
change to logic I cannot judge.

Scenario: A restyle passes
Given a look-and-feel change that edits only views, pages and stories
When its check runs
Then it passes, and says the change stayed within the look

Scenario: A change to logic fails
Given a look-and-feel change that also edits a logic, session or edge file
When its check runs
Then it fails, naming each file outside the look
And says that this is a handoff

Scenario: A change to the rules fails
Given a look-and-feel change that edits the Guard files, the end-to-end suite or a test
When its check runs
Then it fails the same way

Scenario: A new view or page is fine
Given a look-and-feel change that adds a new view, page or story, a Prototype included
When its check runs
Then it passes

Scenario: Tickets and recordings are fine
Given a look-and-feel change that adds a handoff ticket or recorded verification
When its check runs
Then it passes

Scenario: Engineering is not limited
Given a nuts-and-bolts change that edits any file
When `task check` runs
Then nothing about the look-and-feel limit fails it

Scenario: The agent is told before it tries
Given the look-and-feel skill
When I read what it may change
Then it names the same file patterns the check uses, and the command that runs the check

## Manual Test Steps

1. In `/look-and-feel`, ask for a restyle of the Search results → the change edits only view and story files, and its
   check passes.
2. By hand, also change a line in a Search session file and run the look-and-feel check → it fails, naming that file
   and calling it a handoff.
3. Revert that line, add a `Prototypes/…` story with its own view, and run the check → it passes.
4. Change `Taskfile.yml` and run the check → it fails.
5. In `/nuts-and-bolts`, change a session file and run `task check` → the limit does not apply.

## Decisions

- ADR 0010 left hard limits as "not yet"; with the role in the file name the limit is three patterns, so it is now
  enforced.
- Look-and-feel may edit views, pages and stories, add handoff tickets and recorded verification, and nothing else.
- Sessions are used as they are; a change that needs one edited is a handoff.
- The limit is checked against what the change touched since main; how the check knows the mode is engineering's
  call, and ADR 0010 records it.
- Settled by engineering, and recorded in ADR 0010: the mode is known by which command is run. `task look` is the
  check, the look-and-feel skill makes it part of its "done when", and `task check` never runs it. Nothing stores the
  mode: no marker file, no setting.
- The look is six patterns, written once in `lookAndFeelLimit.ts` and held equal to the skill's by a test:
  `src/**/*.view.tsx`, `src/**/*.page.tsx`, `src/**/*.view.stories.tsx`, `src/**/*.page.stories.tsx`,
  `.tickets/*/*.md`, `.verification/**`. Archived tickets and verification are outside it.
- "Since main" is the merge-base with `main`; `LOOK_BASE` names another branch. Committed, staged, edited and
  untracked files all count, a deletion counts, and a rename counts by both names.
- A view's or page's own test is a test, so it is outside the look.
- The limit tells an agent that runs it; it does not stop one that doesn't. Work committed straight onto `main` has
  already left the base, so only what is not yet committed there is seen.
