# 03: Every file belongs to a Layer

**User value:** a Layer's owner can rely on the boundaries check to say exactly what may reach into their Layer and
what their Layer may use, including npm packages, and no folder escapes the rules.

**Blocked by:** None

## User Stories

**As a** Layer owner, **I want** the boundaries check to be an allow-list, **so that** a new folder, or a package my
Layer was never meant to use, fails the check instead of slipping through.

**As a** developer, **I want** a `shared` Layer for small helpers every Layer uses, **so that** they have one home that
cannot turn into a dumping ground.

Scenario: A file outside every Layer fails
Given a new file in a folder under `src/` that no Layer names, such as `src/utils/`
When the developer runs `task boundaries`
Then it fails, naming the file and saying it belongs to no Layer

Scenario: A package the Layer may not use fails
Given a component that imports a package not on the components Layer's list, such as `@tanstack/react-query`
When the developer runs `task boundaries`
Then it fails, naming the file, the package, and the packages the Layer may use

Scenario: Node built-ins are packages too
Given a hook that imports `node:fs`
When the developer runs `task boundaries`
Then it fails, saying hooks may not use it

Scenario: Every Layer may use shared
Given a helper in `src/shared/` imported from core, features, hooks, components, widgets, pages and app
When the developer runs `task boundaries`
Then it passes

Scenario: Shared imports nothing of ours
Given a file in `src/shared/` that imports from any other Layer, React, or `node:*`
When the developer runs `task boundaries`
Then it fails, saying shared may import nothing of ours and no React or I/O

Scenario: Today's code passes
When the developer runs `task check` on the code as it is, plus `src/shared/`
Then it passes, and the app behaves exactly as before

Scenario: Each Layer says what it is
When the developer opens any Layer's README
Then it says what belongs there, which Layers and packages it may import, and how it is checked

## Manual Test Steps

1. `task boundaries` → passes.
2. Add `src/utils/x.ts` exporting a constant → `task boundaries` fails, naming `src/utils/x.ts` as in no Layer. Delete it.
3. Add `import { useQuery } from '@tanstack/react-query'` to a component → fails, listing the components Layer's
   packages. Revert.
4. Add `import { readFileSync } from 'node:fs'` to a hook → fails. Revert.
5. Add a helper in `src/shared/` and import it from a component and a feature → passes. Make the helper import React →
   fails. Revert both.
6. `pnpm vitest run boundaries.test.ts` → the new cases pass.
7. Read `.docs/adr/` → a new ADR lists the Layers, what each may import, and why the Layer is the unit of ownership.
8. Read `.docs/GLOSSARY.md` → it defines **Layer**.
9. `task check` → passes; `task e2e` → passes.

## Decisions

- The Layer is the unit of ownership: one Layer is one folder, owned by one person or team, across every feature.
- Owned means: every file is in exactly one Layer; each Layer lists the Layers and packages it may import (`node:*`
  included); each Layer has its own check; interfaces between Layers are in core, with contract tests (later tickets).
- The boundaries check is an allow-list: an import no rule allows fails, and so does a file in a folder no rule names.
- `src/shared/`: pure helpers; imports nothing of ours, no React, no I/O, no package unless listed; every Layer may
  import it; plain Vitest.
- No `index.ts` barrels per Layer, and no list of owners: that is the future CI ticket.
- The ADR records the target Layers of this epic (core, shared, features, clients, server, infrastructure, engines,
  hooks, components, widgets, pages, app, and fakes); later tickets add each to the rules as it appears.
- New glossary term **Layer**: a folder of the code that one person or team owns, with the Layers and packages it may
  import, and its own check. _Avoid_: module, tier, package.
- No glossary term for the model an Engine asks: it is configuration and will be abstracted away.
