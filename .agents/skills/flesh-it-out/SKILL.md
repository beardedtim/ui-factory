---
name: flesh-it-out
description: Grills the user relentlessly to turn a product idea into handoff tickets in `.tickets/<epic>/` - vertical slices with Manual Test Steps that engineering builds with /nuts-and-bolts. Use when /look-and-feel needs a handoff, or the user wants to plan a product idea.
---

# Flesh It Out

Turn a product idea into **handoff tickets**: the spec, in the product's own words, that engineering builds without
asking anything. The idea is often a prototype, components with stories titled `Prototypes/…`. You write tickets,
never code.

## 1. Grill

Interview the user relentlessly until you reach a shared understanding. Map it as a **design tree**: every
decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the
questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one
round, then wait for the answers. Format a round like so:

```
❓ **Q1** - **<question title>**:

<question body, including any choices>

➡️ <your recommended answer>

---

❓ **Q2** - ...
```

Word each question so "yes" accepts your recommendation. A question that depends on another question still open
this round belongs to a later round.

Finding _facts_ is your job; _decisions_ are the user's. When a question needs a fact from the repo, dispatch a
subagent to find it, and ask the rest of the frontier while it works.

Steer the tree toward what the tickets need: the user value, what a person sees and does, the edge cases, and
what is out of scope.

Done when: the frontier is empty, every branch visited with nothing silently assumed, and the user confirms you
share an understanding.

## 2. Slice

Break the work into **vertical slices**. Each slice:

- delivers one piece of user value a person can see or do, cutting through every layer it needs;
- can be verified on its own by following its Manual Test Steps;
- fits in a single fresh context window.

Present the slices as a numbered list: title, the user value, and the slices that block it. Ask whether the
granularity is right, whether the blocking edges are right, and whether any slice should be split or merged.

Done when: the user approves the breakdown.

## 3. Write the Tickets

Write one file per slice at `.tickets/<epic>/<NN>-<slug>.md`, where `<epic>` is a kebab-case name for the whole
request and `NN` counts from `01` in dependency order, blockers first. If the epic folder exists, continue its
numbering; a new epic numbers from `01` in its own folder. Tickets under `.archive/` are history: never implement or
edit them.

```md
# <NN>: <Title>

**User value:** what a person can do once this ticket is done.

**Blocked by:** the `<NN>-<slug>` of each blocking ticket, or "None".

**Prototype:** the `Prototypes/…` stories that show it, or "None".

## User Stories

**As a** <who>, **I want** <what>, **so that** <why>.

Scenario: <one behaviour>
Given <the starting state>
When <the user acts>
Then <what the user observes>

## Manual Test Steps

1. <action a reviewer takes> → <what they should see>

## Decisions

The answers from the grilling this ticket depends on, each in one line.
```

Write one scenario per behaviour, including each edge case settled in the grilling. Each `Then` names something
a user can observe, in the product's own words: what they see on screen, never how it is built. Use `And` to add
a step to any clause.

Describe behaviour from the user's side, and leave file paths and code to the implementer.

Done when: every approved slice has a ticket file. Then tell the user that engineering builds the epic with
`/nuts-and-bolts`, and may write back on a ticket what has to change for it to work.
