# 01: Two skills, one per kind of user

**Goal:** the user picks how the agent works by invoking `/nuts-and-bolts` (they read the code) or `/look-and-feel`
(they judge the product by using it). `AGENTS.md` only orients and asks which.

**Done when:**

- `.agents/skills/nuts-and-bolts/` and `.agents/skills/look-and-feel/` exist, as drafted in the session that wrote this
  plan.
- `AGENTS.md` has no workflow rules: what the app is, where things are, the Together key rule, and "before changing
  anything, ask which mode, unless one was invoked".
- `flesh-it-out` writes the handoff ticket for `/look-and-feel`; `testing` asks for recorded verification only there.
- `make-it-so` is deleted, and nothing names it: not `flesh-it-out`, `look-and-feel`, `AGENTIC_WORKFLOW.md` or the
  README.
- `AGENTIC_WORKFLOW.md` describes the two modes.
- An ADR records the decision; the glossary names the two without clashing with "build mode".

**Decisions:**

- `/look-and-feel` may change `components`, `widgets`, `pages` and their stories; it reads `hooks` and never changes
  them. `useState`/`useReducer` for state about the look is fine; anything needing a client, a query or a rule from
  `features` is a handoff.
- `/nuts-and-bolts`: plan in chat, build in session, `task check`, the user reads the diff. No ticket unless the work
  spans sessions, no recorded verification.
- Prototypes are components with stories titled `Prototypes/…`, their fake data in the story.
- `make-it-so` is retired: each mode's skill says how its work is built. `/look-and-feel` builds in the session,
  with no worktree or review subagent; its checks and recorded verification are its review.
