---
name: nuts-and-bolts
description: Change anything, at any size, for someone who reads the code - a plan in chat, built in this session, the diff as the review. Use when the user invokes /nuts-and-bolts, or picks it when asked which mode.
---

# Nuts and Bolts

The user reads every diff. That review is the safety net, so keep ceremony to a minimum.

## 1. Agree the Plan

State the goal, how we'll know it's done (commands and their expected output), and any decision the user needs
to make. Keep it short, and ask only what you can't find in the repo.

If a handoff ticket from `/look-and-feel` describes the work, start from it and its linked `Prototypes/…` stories.
Where the prototype can't work as drawn, say what has to change and write that back on the ticket.

Write the plan to `.tickets/<epic>/<NN>-<slug>.md` only if the work spans more than one session, under three
headings: Goal, Done when, Decisions. Aim for about 100 words.

Done when: the user agrees with the plan.

## 2. Build

Work in this session, designing with the project-coding skill and testing with the testing skill. Throw-away
tooling may not need a test; say when you skip one.

Use subagents or worktrees only when independent work in parallel clearly pays.

Done when: `task check` passes.

## 3. Hand Over

Summarise what changed and why, and point at the parts of the diff worth a close look. Record an ADR or glossary
entry, with the domain-modeling skill, only for a decision that should outlast this change.

The diff is the record: no `.verification/` and no recordings. Commit and push only when asked.

Done when: the user has the diff and the summary.
