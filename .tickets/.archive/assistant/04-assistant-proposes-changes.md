# 04: The assistant proposes instead of overwriting

**User value:** a user's own edits in the Workspace are never silently overwritten by the assistant; they see what
the assistant wanted to change and choose.

**Blocked by:** 03-user-drives-workspace-search

## User Stories

**As a** user, **I want** the assistant to ask before changing something I just edited, **so that** I don't lose my
work while it was replying.

Scenario: No edit during the reply
Given the Workspace shows the results for "policy"
When the user asks "search for report" and doesn't touch the Workspace until the reply arrives
Then the widget changes to "report" directly, with no notice

Scenario: The user edits during the reply
Given the Workspace shows the results for "policy" and replies are slow
When the user asks "search for report" and, before the reply arrives, changes the box to "audit"
Then the widget keeps "audit" and its results
And a notice above the widget says "The assistant wants to change this search to "report"" with Apply and Dismiss

Scenario: Apply
Given the notice offers "report"
When the user clicks Apply
Then the notice goes and the widget shows "report" and its results
And asking "what am I looking at?" gets the "report" answer

Scenario: Dismiss
Given the notice offers "report"
When the user clicks Dismiss
Then the notice goes and the widget keeps "audit"
And asking "what am I looking at?" gets the "audit" answer

Scenario: A newer proposal
Given the notice offers "report"
When the user asks "search for budget" and edits the box again before the reply arrives
Then the notice offers "budget" in place of "report"

Scenario: A new question clears the notice
Given the notice offers "report"
When the user sends any new question
Then the notice goes

Scenario: The Workspace is collapsed
Given the user collapsed the Workspace after editing it, during the reply
When the assistant's proposal arrives
Then the Workspace toggle shows a dot
And expanding the Workspace shows the notice

## Manual Test Steps

1. Run `task dev`, open `/assistant`, ask "search for policy" → "policy" results, no notice.
2. Create `.assistant-slow`. Ask "search for report" and, while "Assistant is thinking…", change the box to
   "audit" → the widget keeps "audit"; when the reply arrives a notice offers "report" with Apply and Dismiss.
3. Click Apply → "report" results, no notice. Ask "what am I looking at?" → it names "report".
4. Repeat step 2 and click Dismiss → "audit" stays. Ask "what am I looking at?" → it names "audit".
5. Repeat step 2 but collapse the Workspace before the reply → the toggle shows a dot; expanding shows the notice.
6. With a notice showing, ask "hello" → the notice goes.
7. Delete `.assistant-slow`. Ask "search for budget" without touching the box → the widget changes directly.
8. Run `task e2e` and `task check` → both pass.

## Decisions

- The API decides, so it stays the single source of truth: every Workspace change bumps a version, each question
  carries the version it saw, and if the user changed the Workspace since, the API keeps the user's state and sends
  the assistant's change as a proposal event in place of an update.
- An edit counts when the user's change reaches the API after the question was sent.
- The notice is pinned above the widget, not a toast, so it can't vanish unseen. Apply sends the proposed state to
  the API as the user's own change; Dismiss keeps the user's state.
- Only the latest proposal shows. Sending a new question clears any open proposal.
- A collapsed Workspace shows a dot on its toggle while a proposal is open.
- Add the proposal event to the ADR, and record Proposal in `.docs/GLOSSARY.md`.
