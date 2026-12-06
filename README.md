# UI Factory

> Web development at the scale of AI Agents

## Overview

This is a demo application for how we can build a UI Factory for Agents to build strong,
robust, trustable code without needing to own every decision made by the Agent implementing.

## Agentic Workflow

See [AGENTIC_WORKFLOW](./AGENTIC_WORKFLOW.md) for how we currently use Agents during the SDLC
for this project.

## Develop

`pnpm install`, then `task --list` for the commands (`task dev`, `task test`, `task lint`). `task check` says
whether a change is OK by running everything, every time: lint, boundaries, every unit test, every story, then the
end-to-end suite. `task look` says whether a `/look-and-feel` change stayed within the look; `task check` never runs
it ([ADR 0010](./.docs/adr/0010-working-modes.md)).

`task e2e` runs the end-to-end suite (`e2e/`) in a real browser against servers started from a fresh e2e build, on
free ports it picks itself, so worktrees can run it side by side
([ADR 0008](./.docs/adr/0008-e2e-suite-on-a-fresh-e2e-build.md)). `task test` does not run it.

Dev switches make the app fail or slow down on purpose, to try its error and waiting states by hand: start it with
their env vars, e.g. `SEARCH_SLOW=1 task dev`. `SEARCH_FAILS`, `SEARCH_SLOW`, `ASSISTANT_FAILS`, `ASSISTANT_SLOW` and
`ASSISTANT_DROPS` each turn one on; `ASSISTANT_SLOW_EVENT_MS` (300), `ASSISTANT_SLOW_STEP_MS` (1500) and
`SEARCH_SLOW_MS` (2000) set how slow the slow ones are. The end-to-end suite sets them per test instead
([ADR 0009](./.docs/adr/0009-dev-switches-by-env-and-request.md)).

The Assistant talks to the Assistant API at `ASSISTANT_API_URL` (default `/api/assistant`, this app's mock
assistant), e.g. `ASSISTANT_API_URL=http://localhost:4000/assistant task dev`. See
[ADR 0001](./.docs/adr/0001-assistant-api.md) for the Events it must send, and [ADR 0002](./.docs/adr/0002-reply-timeline-and-steps.md)
for the Steps and Thinking a Reply shows.

Code lives in one folder per feature under `src/` (`search`, `assistant`, and `shell` for what belongs to none), and
every file carries its role in its name: logic, session, view, page or edge. `task boundaries` fails on a file with no
role or outside a feature folder, or an import its role's rule does not allow
([ADR 0013](./.docs/adr/0013-features-and-roles.md)).
