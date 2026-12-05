<!-- intent-skills:start -->

## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:

- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

# UI Factory

A demo app, Search and an Assistant, built to show how agents can write code people can trust without reading every
line of it.

## Where Things Are

- `src/`: the app, split into Layers (`app`, `pages`, `widgets`, `components`, `hooks`, `features`, `clients`,
  `server`, `core`, `shared`, `fakes`). Which Layer may import which is in ADR 0006, and `task check` enforces it.
- `e2e/`: the end-to-end journeys.
- `.docs/GLOSSARY.md`: the words we use. Name things with them.
- `.docs/adr/`: why things are the way they are.
- `.tickets/` and `.verification/`: planned and verified work. Anything under `.archive/` is history.
- `.agents/skills/`: how we work. `.claude/skills` points there.

## Modes

Before changing anything, ask the user which mode they are in, unless they already invoked one:

- `/look-and-feel`: for product. Changes how things look, and prototypes new ideas on fake data.
- `/nuts-and-bolts`: for engineering. Changes anything, and builds what prototypes hand over.

Each mode's skill says what it may touch and how the work is checked. Answering questions needs no mode.

## The Together Key

`task dev:together` spends the developer's money. Never run it, or anything else that uses the Together key, without
the developer's go-ahead, and never read `.env.together`, which holds the key. Tests use a fake Together server.
