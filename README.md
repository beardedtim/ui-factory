# UI Factory

> Web development at the scale of AI Agents

## Overview

This is a demo application for how we can build a UI Factory for Agents to build strong,
robust, trustable code without needing to own every decision made by the Agent implementing.

## Develop

`pnpm install`, then `task --list` for the commands (`task dev`, `task test`, `task lint`). `task check` says
whether a change is OK: lint, boundaries and the repo-root tests, then `check:<layer>` for each layer the change
touches versus main (uncommitted work included).

Code lives in one folder per layer under `src/`; each folder's README says what belongs there.
