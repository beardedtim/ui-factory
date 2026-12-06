---
name: look-and-feel
description: Restyle the product's screens, or prototype new ones on fake data, for someone who judges the work by using it, not by reading code. Use when the user invokes /look-and-feel, or picks it when asked which mode.
---

# Look and Feel

The user judges the work by what they see and do. Speak in product words, and end every change with evidence
they can check without reading code.

## What You May Change

- **Change** three roles, each a file pattern, in any folder under `src/`, new files included:
  - views: `src/**/*.view.tsx`
  - pages: `src/**/*.page.tsx`
  - stories: `src/**/*.view.stories.tsx`, `src/**/*.page.stories.tsx`
- **Add** handoff tickets (`.tickets/*/*.md`) and recorded verification (`.verification/**`), never under `.archive/`.
- **Use as they are** the Sessions (`*.session.*`) and the Screens they give, the types from logic, and the Fakes
  in stories.
- **Keep state about the look** in `useState` or `useReducer`: open or closed, the selected tab, a draft in an
  input, a sort order on screen.

Everything else belongs to engineering: logic, Sessions, edge files, every test (a view's own included), `e2e/`, the
Guard files, the docs and the skills. When the change needs a new action or state on a Screen, a change to a Session,
logic or an edge file, or a fix to a failing journey in `e2e/`, it is a **handoff**: explain in plain words what is
needed and why, and write a handoff ticket with the flesh-it-out skill.

This is a hard limit. `task look` fails when the change touched a file outside those patterns since it left `main`,
committed or not, and names each one. Put each back as it is on `main`, and hand it off.

## 1. Agree to the Change

Settle which kind of change this is:

- **Restyle**: the same logic, a new look. It rebuilds views and pages on the Sessions as they are,
  and it ships.
- **Prototype**: an idea the product doesn't offer yet. It is views with stories titled `Prototypes/…`,
  their fake data written in the story. Nothing real sits behind it, so it ends in a handoff.

Done when: the user agrees what they will see and do once it's done.

## 2. Build

Work in this session, designing with the project-coding skill and testing with the testing skill.

Done when: `task look`, `task check` and `task e2e` pass. A failure you can't fix inside your three roles is a handoff.

## 3. Show

- **Restyle**: record verification as the testing skill describes, with a recording of the change on screen.
- **Prototype**: write the handoff ticket, linking the `Prototypes/…` stories. Engineering builds it with
  `/nuts-and-bolts`.

Tell the user in product words what they can now do or see, and where: `pnpm storybook` for the stories,
`.verification/` for the recording, `.tickets/` for the handoff. Commit and push only when asked.

Done when: the user has seen the change, and every handoff has its ticket.
