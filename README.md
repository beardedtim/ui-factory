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
whether a change is OK: lint, boundaries and the repo-root tests, then `check:<layer>` for each layer the change
touches versus main (uncommitted work included), then `task e2e` if the app or pages layer is touched.

`task e2e` runs the end-to-end suite (`e2e/`) in a real browser against its own `vite dev` servers on ports
3200-3203, and a stand-in for another assistant on port 3204; `task test` does not run it.

The Assistant talks to the Assistant API at `ASSISTANT_API_URL` (default `/api/assistant`, this app's mock
assistant), e.g. `ASSISTANT_API_URL=http://localhost:4000/assistant task dev`. See
[ADR 0001](./.docs/adr/0001-assistant-api.md) for the Events it must send, and [ADR 0002](./.docs/adr/0002-reply-timeline-and-steps.md)
for the Steps and Thinking a Reply shows.

Code lives in one folder per layer under `src/`; each folder's README says what belongs there.
