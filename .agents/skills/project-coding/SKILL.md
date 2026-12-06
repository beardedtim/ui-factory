---
name: project-coding
description: How we design code - simple, verified, throw-away. Use when designing, refactoring, or implementing code.
---

# Good Code

The most important rule of this codebase is that it can be _changed_, verifiably. Each property below makes that
true, and each builds on the one before it.

## Simple

Code does what it _says_ and nothing else. Write it _declaratively_: it expresses the _business value_ we want,
not the steps to get there. Keep the imperative parts small and at the edges, so the rest reads like a
description of the product.

## Verified

Simple code is easy to verify. Cover it with tests that are themselves simple and declarative (see the testing
skill). When code is hard to test, simplify the code.

## Throw-away

Simple, verified code can be replaced. Any _role_ of a feature can be thrown away and rewritten behind the same
interface without touching any other: the views behind the Screen, an Adapter behind its Contract test. Code is
cheap; the interfaces and the tests that drive them are what we keep.

## Tools

Look an API up before writing against it. Each role has its own source:

- views and pages (`*.view.tsx`, `*.page.tsx`): the Storybook MCP, for the views and stories we already have, and
  the Chakra MCP, for Chakra v3's components and props.
- edge files (`*.edge.ts`): TanStack's skills for Router and Start, which ship with the installed packages:
  `pnpm exec intent list`, then `pnpm exec intent load <package>#<skill>` for each one that matches.

A running Storybook serves the Storybook MCP. Before you edit a story, or a file a story covers, start one in the
background with `pnpm storybook`. It runs on `$STORYBOOK_PORT` (6006 when unset), the port `.mcp.json` points the
MCP at, so each unit of work gets its own Storybook when its session starts with its own free port
(`STORYBOOK_PORT=6107 claude`). When that port is already taken, ask the user for a free one: the MCP reaches only
its own port.

## Done When

- Every module you touched reads as a statement of what it does.
- Every role is reached only through its interface, and its tests drive only that interface.
- You could delete any file you touched, rewrite it, and the existing tests would tell you whether the
  rewrite is correct.
- Every server you started for the work, Storybook included, is stopped.
- You reviewed the finished unit of work with the code-review skill (or a review skill, where code-review is
  missing), and fixed or reported each finding.
