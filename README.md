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
whether a change is OK: lint, boundaries and the repo-root tests, then `check:<layer>` for each Layer the change
touches versus main (uncommitted work included), then `task e2e` if app, pages or `e2e/` is touched. A change to core,
shared or the Guard files (the rules, the tools' config, `package.json`, the repo-root tests) runs every
`check:<layer>`, then `task e2e` ([ADR 0006](./.docs/adr/0006-layers.md)).

`task e2e` runs the end-to-end suite (`e2e/`) in a real browser against its own `vite dev` servers, on five ports
from the base port in `e2e/.ports` (3200 if there is none; the file is gitignored). Worktrees with different bases,
e.g. `echo 3300 > e2e/.ports`, can run it side by side. `task test` does not run it.

The Assistant talks to the Assistant API at `ASSISTANT_API_URL` (default `/api/assistant`, this app's mock
assistant), e.g. `ASSISTANT_API_URL=http://localhost:4000/assistant task dev`. See
[ADR 0001](./.docs/adr/0001-assistant-api.md) for the Events it must send, and [ADR 0002](./.docs/adr/0002-reply-timeline-and-steps.md)
for the Steps and Thinking a Reply shows.

Code lives in one folder per Layer under `src/`; each folder's README says what belongs there, what it may import, and
how it is checked. `task boundaries` fails on a file in no Layer, or an import its Layer's rule does not allow
([ADR 0006](./.docs/adr/0006-layers.md)).
