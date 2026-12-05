---
name: make-it-so
description: Implements a ticket or epic from `.tickets/` end to end - plan, subagents in worktrees, review, verification, squash-merge to main. Use when asked to implement a defined ticket, epic, or story.
---

# Make It So

## 1. Check the Tickets

Tickets and verification under `.archive/` are history: never implement, re-verify or edit them. A new epic numbers
its tickets from `01` in its own folder. For each ticket in scope, confirm that:

- It is one vertical slice of user value, and you can state what a human can do once it is done.
- It has Manual Test Steps a reviewer can follow.
- It has no open questions.

If the slice or its user value is unclear, stop and send the user to the flesh-it-out skill. If Manual Test
Steps are missing, write them with the user.

Done when: every ticket passes all three checks.

## 2. Plan

For the set of tickets, decide what research is needed, the order of work, and which tickets can run in
parallel. Create a branch named `agentic/<epic-or-ticket>`; all work lands there.

Done when: every ticket has a place in the order.

## 3. Implement

For each ticket, in order:

1. Dispatch an implementation subagent in its own worktree. Give it only what it needs: the ticket, an
   instruction to use the project-coding and testing skills, and notice that you will verify its work.
2. Dispatch a fresh subagent to review the change, and apply its fixes.
3. Merge the result into the `agentic/` branch. Run the full `task check` and `task e2e` on the `agentic/` branch after each merge.
   - Two worktrees that each passed can still break once combined, and nothing catches that today.
4. follow the ticket's Manual Test Steps yourself, and record the
   verification in `.verification/<epic>/<issue>/` as the testing skill describes.
5. Stop and remove any remaining dev servers, timers, watchers, etc left from the subagent.

Done when: every ticket's Manual Test Steps pass on the `agentic/` branch and its verification is recorded.

## 4. Finish

Squash-merge the `agentic/` branch into `main`, ending the commit message with:

```
Done By: Agent 57 (<8 random letters and numbers>)
```
