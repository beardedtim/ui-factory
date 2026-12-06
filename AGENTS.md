# UI Factory

A demo app, Search and an Assistant, built to show how agents can write code people can trust without reading every
line of it.

## Where Things Are

- `src/`: the app, one folder per feature (`src/search/`, `src/assistant/`), and `src/shell/` for what belongs to
  none. Every file carries its role in its name: logic, session, view, page or edge (`SearchView.view.tsx`). What each
  role may import is in ADR 0013, and `task check` enforces it.
- `e2e/`: the end-to-end journeys.
- `.docs/GLOSSARY.md`: the words we use. Name things with them.
- `.docs/DEVELOPER.md`: general commands to run
- `.docs/adr/`: why things are the way they are.
- `.tickets/` and `.verification/`: planned and verified work. Anything under `.archive/` is history.
- `.agents/skills/`: how we work. `.claude/skills` points there.
