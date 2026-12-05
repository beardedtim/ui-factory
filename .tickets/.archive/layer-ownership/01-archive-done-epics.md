# 01: Archive the done epics

**User value:** a developer or agent looking for work sees only live tickets, and old Manual Test Steps (which name
flag files and folders that are about to change) stop looking like instructions to follow.

**Blocked by:** None

## User Stories

**As a** developer, **I want** finished epics moved out of the way, unedited, **so that** `.tickets/` lists only work
still to do, and the history stays readable.

**As an** agent, **I want** to be told archived tickets are history, **so that** I never implement, re-verify or update
one.

Scenario: Done epics move to the archive
Given the epics foundations, search-session, assistant and assistant-engine are all done
When the developer lists `.tickets/`
Then they see `.archive` and the live epics, and none of those four
And `.tickets/.archive/` holds the four epics, each ticket unchanged

Scenario: Their verification moves with them
When the developer lists `.verification/`
Then the four epics are under `.verification/.archive/`, each issue's evidence unchanged

Scenario: Agents are told the archive is history
When an agent reads the project instructions, or the flesh-it-out, make-it-so or testing skills
Then they say tickets and verification under `.archive` are history: never implemented, re-verified or edited
And they say a new epic numbers its tickets from `01` in its own folder

Scenario: Nothing else changes
When the developer runs `task check`
Then it passes, as before

## Manual Test Steps

1. `ls .tickets .verification` → each shows `.archive` and `layer-ownership`, and none of foundations, search-session,
   assistant, assistant-engine.
2. `ls .tickets/.archive .verification/.archive` → the four epics in each.
3. `git show --stat HEAD` (or the change's diff with `-M`) → every archived file is a pure rename, 100% similar.
4. Read AGENTS.md and the flesh-it-out, make-it-so and testing skills → each says `.archive` is history, not work.
5. `task check` → passes.

## Decisions

- Archive to `.tickets/.archive/` and `.verification/.archive/`: the dot shows it is not an epic.
- Files move unedited; old Manual Test Steps are not rewritten for the Dev switches.
- This is the epic's first ticket, after assistant-engine 07 landed.
