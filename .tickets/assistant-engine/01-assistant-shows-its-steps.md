# 01: The assistant shows its steps

**User value:** a user sees what the assistant did to answer, each lookup as a step in the Reply, in the order it
happened, and can look inside a step to see what it found.

**Blocked by:** None

## User Stories

**As a** user, **I want** to see the lookups the assistant makes while it answers, **so that** I know what its
answer is based on.

Scenario: A step appears while it runs
Given replies stream slowly
When the user asks "research policy"
Then a step line "Searching for "policy"" shows in the Reply with a spinner
And it turns into "Searched for "policy" · 5 documents" when the lookup is done

Scenario: Steps and text come in the order they happen
Given replies stream slowly
When the user asks "research policy"
Then the Reply shows its parts in order as they arrive, for example some text, then a step, then another step, then
more text, each below the one before

Scenario: Looking inside a step
Given a Reply shows the step "Searched for "policy" · 5 documents"
When the user expands the step
Then it lists the titles of the documents it found
And collapsing it hides them again

Scenario: A step finds nothing
When the user asks "research zzzz"
Then the step reads "Searched for "zzzz" · no documents" and expanding it shows nothing found

Scenario: A step fails
Given searching the documents fails
When the user asks "research policy"
Then the step is marked failed, reading "Search for "policy" failed"
And the Reply still finishes, saying it could not look that up

Scenario: Looking something up leaves the Workspace alone
Given the Workspace shows a search for "report"
When the user asks "research policy"
Then the Workspace still shows "report", and no Proposal appears

Scenario: Showing a search is unchanged
When the user asks "search for policy"
Then the Workspace opens Search for "policy" as before, and the Reply shows no step

Scenario: Stopped mid-step
Given replies stream slowly
When the user asks "research policy" and clicks Stop while a step is still running
Then the Reply stays as far as it came, marked "Stopped", and the step no longer shows a spinner

## Manual Test Steps

1. Run `task dev`, create `.assistant-slow`, open `/assistant` and ask "research policy" → a step "Searching for
   "policy"" with a spinner appears, turns into "Searched for "policy" · 5 documents", and the Reply's text comes in
   order around the steps.
2. Expand the step → the titles of the found documents; collapse it → they hide.
3. Ask "research zzzz" → the step reads "Searched for "zzzz" · no documents".
4. Create `.search-fails` and ask "research policy" → the step reads "Search for "policy" failed" and the Reply still
   finishes. Delete `.search-fails`.
5. Ask "search for report", then "research policy" → the Workspace still shows "report", with no Proposal.
6. Ask "research policy" and click Stop during a step → the Reply is marked "Stopped", no spinner is left.
7. Delete `.assistant-slow`. Run `task e2e` and `task check` → both pass.

## Decisions

- A Reply is a timeline: an ordered list of parts, here steps and text, shown in the order they arrive. Text that
  comes after a step is a new text part below it, each formatted as markdown as before.
- New Events: `step.start { id, title }` and `step.end { id, title, detail?, failed? }`. They are generic: the Assistant
  API writes the wording (title, and detail as the found titles), and the UI shows any step without knowing what tool
  ran. Specific UI for specific steps may come later; not now.
- A step shows as one compact line, a spinner while it runs, collapsed by default, expandable to its detail.
- The scripted mock gets "research X" (any case), which looks up X in the same documents as `/search` in one or two
  steps, then answers with text, without touching the Workspace. "search for X" stays the way to show a search.
- A failed lookup shows as a failed step; the assistant carries on and still finishes the Reply.
- Stopped and interrupted Replies behave as before; a step left running shows no spinner once the Reply ends.
- Record the timeline, the parts and the step Events in a new ADR 0002 that extends ADR 0001, and the new terms
  (e.g. Step, Timeline) in the glossary.
- Keeping steps in History is ticket 03; this ticket does not change what a reopened Conversation shows.
