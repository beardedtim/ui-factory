# 07: The old Layers are gone

**User value:** a person finds one rules list, one ADR and one glossary that all say Role, with no Layer folders,
READMEs or rules left to reconcile.

**Blocked by:** `03-the-shell-in-the-new-shape`, `05-the-assistants-screens-in-the-new-shape`

**Prototype:** None

## User Stories

**As a** person new to the repo, **I want** the rules in one short place, **so that** I can learn what may import what
in a minute.

Scenario: One list of five
Given the repo after this ticket
When I open the boundaries rules
Then I find five entries, one per role, each saying what it may import and which packages it may use
And nothing about Layers

Scenario: Only feature folders
Given `src/`
When I list its folders
Then I see one per feature and the shell, and none of the old Layer folders or their READMEs

Scenario: A stray file still fails
Given a new file under `src/` with no role in its name, or outside a feature folder
When I run `task boundaries`
Then it fails, saying why

Scenario: The end-to-end suite stays apart
Given an end-to-end spec that imports from `src/`
When I run `task boundaries`
Then it fails, as before

**As a** person reading the docs, **I want** them to describe the code as it is, **so that** no page sends me to a
folder that is gone.

Scenario: The words
Given the glossary
When I look up Role, Screen, View, Page and Session
Then each is defined, Session in general with the Search session as one
And Layer and Owned area are gone, and Contract test, Adapter, Fake, Framework, Address and Guard files no longer
mention Layers

Scenario: The decision
Given the ADRs
When I open 0006
Then it says it is superseded and by which ADR
And the new ADR gives the five roles, the Screen as the seam, the two levels of story, why features replaced Layers,
and what was considered

Scenario: How we work
Given `AGENTS.md`, the README, `AGENTIC_WORKFLOW.md`, ADR 0010 and the skills
When I read where things are and what `/look-and-feel` may change
Then they speak of features and roles: views, pages and stories, with Sessions used as they are

## Manual Test Steps

1. Run `ls src` → feature folders and the shell only.
2. Open the boundaries rules → five role entries; search the repo outside `.archive/` and superseded ADRs for
   "Layer" → no matches.
3. Add `src/search/helper.ts` and run `task boundaries` → it fails for having no role. Add `src/x.view.tsx`, outside
   any feature folder → it fails too. Delete both.
4. Read the new ADR without opening any code → the shape and its reasons are clear.
5. Open the look-and-feel skill → what it may change is three roles, named as file patterns.
6. Run `task check` → it passes.

## Decisions

- The glossary gains Role, Screen, View, Page and a general Session, and drops Layer and Owned area.
- "View" stays a word to avoid for a Widget: a Widget is shown by a View, but is not one.
- One new ADR replaces 0006 and amends 0010; archived tickets are history and are not edited.
- Ownership is by role, across every feature: whoever owns the views owns the look of every feature.
- The allow-list survives: five entries, a file with no role fails, the end-to-end suite imports nothing from `src/`.
- The repo-root boundaries tests shrink to the role rules.
- Settled by the developer, and recorded in ADR 0013: any folder under `src/` whose files all carry roles is a
  feature, so a new feature folder is not named in the rules.
- ADR 0013 also replaces ADR 0012, the record while both shapes stood, so one ADR holds the rules.
