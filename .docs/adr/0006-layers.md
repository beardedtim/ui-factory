# The Layer is the unit of ownership, and the boundaries check is an allow-list

The code is split into Layers: one Layer is one folder under `src/`, owned by one person or team, across every feature.
Owned means:

- every file is in exactly one Layer;
- each Layer lists the Layers and the packages it may import, Node built-ins (`node:*`) included;
- each Layer has its own check (`task check:<layer>`);
- each interface between Layers has a Contract test beside it (`<interface>.contract.ts`) that every implementation and
  its one Fake run. Core holds only the interfaces the UI builds against, such as the Assistant API; what the server
  asks of infrastructure, such as asking a model, the server writes in its own words beside its own code
  ([ADR 0011](./0011-one-adapter-asks-a-model.md)).

`task boundaries` enforces the first two with dependency-cruiser (`.dependency-cruiser.cjs`), as an allow-list: an import
no rule allows fails, and so does a file in a folder no Layer names. Each Layer's entry there is its whole rule: the
Layers it may import (or only the types of), the packages its code may use, and the packages its tests and stories may
use as well; its folder is `src/<layer>/` unless the entry names another. Adding a Layer is adding one entry, its
folder, its README and its `check:<layer>` task.

## Why the Layer, and why an allow-list

A feature cuts across every Layer, but the skills to own the code do not: whoever owns the components owns Chakra and
the look of every feature, whoever owns the server owns its HTTP answers. So the Layer, not the feature, is what one
person or team owns. An owner can only rely on their boundaries if nothing slips past them: with a deny-list (the rules
before this ADR), a new folder, or a package no one thought to forbid, was allowed by default. With an allow-list, the
owner reads one entry to know exactly what may reach into their Layer and what their Layer may use.

## The Layers

The Layers, and what each may import.

| Layer | What belongs there | May import |
| --- | --- | --- |
| core | Pure domain types and logic, and the interfaces the UI builds against | shared |
| shared | Small pure helpers every Layer uses | nothing of ours; no React, no I/O, no package unless listed |
| features | Pure feature logic: the Conversation, the Workspace and the Search state | core, shared; no package |
| clients | The browser's adapters to the outside: the Assistant API client and its Event reader | core, shared |
| server | The app's own Assistant API, its Engines, and the search and Manifest answers, given what they need by the app: Adapters to ask a model, find documents and read the Manifest, the Dev switches and the Conversation store; it reaches nothing outside | core, shared; no package, no Node built-in, no `fetch` and no `process.env`, its tests included |
| infrastructure | One Adapter per outside system, doing what a type the server wrote says; it reads no settings | core, shared, types from server; `node:*`, the network; no `process.env` |
| hooks | React hooks connecting features to React | features, shared, types from core; React, TanStack Query |
| components | Presentation, props in and markup out | shared, types from core; React, Chakra, react-markdown, remark-gfm, remend |
| widgets | Components wired to hooks | hooks, components, shared, types from core; React, Chakra |
| pages | One page per route, arranging widgets | widgets, shared, types from core; React, Chakra |
| app | The shell: entry, router, routes, server functions, providers, and the wiring that hands the server what it needs | every Layer; React, Chakra, TanStack Query, Router and Start |
| fakes | One Fake per core interface, keeping its Contract test | core, shared; only tests and stories may import it |

Only the app may use the framework, TanStack Start and Router: its own rule in `task boundaries` says so whichever
Layer reaches for it, so feature logic and clients stay plain code that plain tests can prove.

Every decision is plain code in the server, and every touch of the outside is in an Adapter: the server may use no
package and no Node built-in (`task boundaries`), nor `fetch` or `process.env` (`task lint`), its tests included, so all
of it is proven by plain tests with what the wiring would hand it; the Dev switches it is handed are no Adapter. An
Adapter may import only types from the server, so it stays thin enough to replace, and may not read `process.env`
(`task lint`): only the app's wiring reads the environment.

Tests and stories obey the same rules, and may also use their Layer's test packages (Vitest, Testing Library,
Storybook). Widgets' Storybook decorators (`src/widgets/with*.tsx`) and core's Contract tests (`*.contract.ts`) count as
tests and stories (a Layer's `testFiles`), and so does every file of the fakes (`forTestsOnly`). Only tests and stories
may import those files, but any Layer's tests and stories may import the fakes. A test that needs both sides of a
contract, such as the client and the app's own Assistant API, lives in app, the only Layer that may import both.

## Owned areas outside src

Two more owned areas sit outside `src/`, with owners and checks like any Layer:

- **The end-to-end suite** (`e2e/`) tests the app as a user meets it, through a browser and HTTP, so it may import
  nothing from `src/` (`task boundaries` checks it too). App owners can refactor without breaking it; it keeps its own
  copy of what it needs, such as the names of the Dev switches.
- **The Guard files** define the rules and the tools: `.dependency-cruiser.cjs`, `Taskfile.yml`, the TypeScript, ESLint,
  Vite, Vitest, Playwright and Storybook config, `package.json` and `pnpm-lock.yaml`, the repo-root tests, and
  `.claude/settings.json` (it guards the Together key, ADR 0005).

`task check` runs the checks of each area a change touches versus main, and of every Layer that may import a touched
Layer, directly or through another Layer (types-only imports count), read from the one list in
`.dependency-cruiser.cjs` (`node .dependency-cruiser.cjs hooks` prints them): a change to the components runs the
checks of components, widgets, pages and app, and none of the server side; a change to the hooks reaches the widgets'
and pages' stories, so it cannot break them unnoticed; a change to the server runs server, infrastructure and app. App
may import every Layer, so its small check runs with every Layer change and proves the wiring. The fakes, which only
tests and stories import, run only their own check, which already runs every test and story that uses them. Letting a
Layer import one more Layer in the rules is all it takes for its check to follow. A change to core, shared or the
Guard files could break every Layer, so it runs the `check:<layer>` of every Layer whose folder holds more than its
README. The end-to-end suite runs after the Layer checks when app, pages or `e2e/` themselves changed, or core, shared
or the Guard files did: never because an import reached app or pages. A change to the rules themselves never passes as
"no areas touched".

## Considered options

- **dependency-cruiser's `allowed` rules**: they are an allow-list too, but every violation is reported as
  `not-in-allowed`, without saying which Layer's rule it broke or what that Layer may use. The forbidden rules are
  generated from the allow-list instead, so each failure names the Layer and says what it may import.
- **A `shared` folder without rules**: the usual dumping ground. `shared` imports nothing of ours, no React and no
  I/O, so only small pure helpers fit there.
- **An `index.ts` barrel per Layer, and a list of owners**: left to a later CI ticket.
