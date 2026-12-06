# How Humans Use This

You pick how your agent works by the mode you start it in. The mode depends on how you judge the work: by reading
the code, or by using the product. If you don't pick one, the agent asks before it changes anything.

## `/look-and-feel`: for product

You judge the work by what you see and do, never by the code. The agent may change how things look (the
views, the pages and their Storybook stories, in every feature), and uses the Sessions behind them as they are.
`task look` fails if its change touched anything else, naming each file.

It does two kinds of work:

- **Restyle**: the same logic, a new look. "Make this page look completely different, using what it already
  does." It ships once the checks pass, and you get a recording of the change and the steps to try it yourself, in
  `.verification/`.
- **Prototype**: "Hey, I want this." The agent draws the idea as stories on fake data, titled `Prototypes/…`, which
  you open with `pnpm storybook`. Nothing real sits behind them yet.

When the work needs real logic, such as a prototype you've settled on or a restyle that needs more than the screens
can do, the agent writes a **handoff ticket** in `.tickets/`. It holds the user stories and the steps to test them, in
the product's own words, linked to the prototype.

## `/nuts-and-bolts`: for engineering

You read the code, so the diff is the review. The agent may change anything. It agrees to a short plan with you in
chat, builds it in the session, and hands over once `task check` passes, pointing at the parts of the diff worth a
close look. It writes a ticket only for work that spans sessions, and records no verification.

This is where handoff tickets get built: the agent turns the prototype into the real thing, or writes back on the
ticket what has to change for it to work.

## Why Two Modes

Each kind of person needs different evidence before they trust the work. Someone who reads the diff needs no more
ceremony than a plan and a passing `task check`. Someone who doesn't needs the agent kept to the screens, checks it
can't edit, and a recording they can watch. See [ADR 0010](./.docs/adr/0010-working-modes.md).
