# A feature is one folder, and each file's role says what it may import

> Replaces [ADR 0006](./0006-layers.md) and [ADR 0012](./0012-features-by-folder-files-by-role.md), and amends
> [ADR 0010](./0010-working-modes.md). This is the one place that says how the code is split and what may import what.

A feature's code lives in one folder directly under `src/`: Search in `src/search/`, the Assistant in
`src/assistant/`. What belongs to no feature, the shell, is one more such folder, `src/shell/`: the header, the nav,
the home page, the Manifest, the Addresses, the Dev switches, the router, the routes and the server's wiring. A folder
holds files only, no folders of its own, so a reader follows a feature top to bottom without a map.

Every file carries one of five roles in its name, before its extension and before `.test`, `.stories` or `.contract`:
`SearchView.view.tsx`, `search.logic.test.ts`. A text file that code reads carries its role like any other
(`assistantSystemPrompt.logic.md`). The role says what the file is, and so what it may import:

| Role | What it is | May import | May use |
| --- | --- | --- | --- |
| logic | Plain code: types, rules, the server's answers, and the Screen | logic | no package, no Node built-in, no `fetch`, no environment |
| session | A hook that gives a live Screen | logic, sessions | React, TanStack Query |
| view | Takes a Screen, or part of one, as props and draws it; may keep state about the look with `useState` | views, types from logic | React, Chakra, what formats a Reply's markdown (react-markdown, remark-gfm, remend), and what shows a Document's text (TipTap: `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/markdown`) |
| page | Calls Sessions and arranges views | views, sessions, pages, types from logic | React, Chakra |
| edge | Server functions, routes, Adapters, wiring: whatever touches the Framework or the outside | every role | anything |

A role may always import its own role, in its own feature or another: Search's declaration as a Widget uses the
Assistant's types, and the Assistant's logic uses the shell's Dev switches. Tests and stories obey their role's rule, and may also use its test
packages: Vitest for logic, Vitest and Testing Library for sessions, Storybook for views and pages. Fakes
(`fakeDocuments.logic.ts`) and Contract tests (`findDocuments.logic.contract.ts`) are for tests and stories only:
nothing else may import them.

## The Screen is the seam

A **Screen** is what a feature offers a person in one place: its state plus the actions a person can take on it, each
described in words beside its type, so an assistant can later read them. It is written down in logic, as a type. The
two sides of a feature meet there and nowhere else:

- a **Session** is a hook that gives a live Screen. It reaches the outside only through what one provider at the top
  hands it (the shell's `Outside`: the Manifest, the Addresses, what Search searches with, what Documents reads with, the Assistant API): the
  real things in the app, where the root route fills it, Fakes in stories and tests. It takes per-page settings, such
  as the starting Query, as options, and never learns of the URL;
- a **view** takes a Screen as props and draws it. It imports only types from logic, so it can decide nothing;
- a **page** is the one place that calls Sessions and hands their Screens to views.

So the look can be rebuilt on the same Screen without touching the logic, and the logic can be rewritten behind the same
Screen without touching a view.

## A feature becomes a Widget by one declaration

The assistant can open a feature in the Workspace, see it as the user does, and act on it as the user could. What makes
a feature able to is one declaration in its own folder, in logic (`src/search/searchWidget.logic.ts`): the Widget's
name, the Workspace's heading, the Proposal's wording, and each action of its Screen the assistant may take, described
in words the model reads. Search and Document are the two (`src/documents/documentWidget.logic.ts`). The Assistant's
folder says nothing of any feature: it knows a Widget only by the declaration the shell hands it, typed in
`src/assistant/widget.logic.ts`, and a test fails if Search's or Documents' names, Search's Query or their tools appear
there outside tests and stories (`nothingAboutFeatures.edge.test.ts`).

- **The assistant's tools are exactly the declared actions.** Each is taken in the Workspace, for the user to see, or,
  where the declaration allows it, out of sight as a Step, a Lookup. So the assistant can do nothing with a Widget
  that a person could not do by hand. What the model is told about the tools, and the part of the mock assistant's
  script that tries the Widget, live beside the declaration.
- **The Manifest turns on showing it, never the Lookup.** The shell hands the declaration over in two places. The
  server's wiring hands the app's own Assistant API every Widget, as served for the user, and makes the cut where it
  reads their Manifest, in one function (`src/shell/servedWidgets.logic.ts`). A feature in the Manifest is the
  user's own: its page, its link, and the assistant showing its Widget in the Workspace. Without it, the Widget keeps
  only its Lookups: the assistant has no tool that shows it, is told of none, and an Edit of it is refused. So Search
  without the Manifest is searched out of sight, as a Step, and never shown. An action may declare a Lookup, a way to
  show, or both, and the Assistant offers a tool only for what is there. Document is always served whole, its Lookup
  and its showing: Documents is core. The root route hands the provider every Widget the app has, so the app draws
  what the Assistant API opens, also when that API is another's ([ADR 0001](./0001-assistant-api.md)): an Event
  naming a Widget with no declaration leaves the Workspace as it was. So the app's own Assistant API never shows
  Search to a user without it; another's may.
- **One rule for Edits and Proposals, for every Widget**, written once in the Assistant: whoever changed the Widget
  last keeps it. The assistant's change of a Widget the user changed since the Question becomes a Proposal.
- **The Widget draws itself.** The Workspace part of the Assistant Screen holds the Widget's state and the user's
  Edit; the feature's own Session and View draw it from them, the same ones as on its page.

- **A rule one Widget needs from another is handed over by the wiring.** Document opens only documents the assistant
  has found in the Conversation, which other Widgets show. The Assistant API keeps, on the Conversation, every state
  of a Widget the assistant has seen there, without reading them: each its Workspace showed, whoever changed it, and
  each the assistant's Lookups found and its Proposals offered, out of sight; and it gives each action that list. The
  rule of what counts as found is one function in the shell (`src/shell/foundDocuments.logic.ts`), asking each
  feature which documents a state of its Widget shows, and the wiring hands it to Documents. So Documents imports
  nothing of Search, and the rule changes in one place. The mock assistant's script is handed over the same way: each
  Widget's part gets from the wiring how to use the other's tool, never its arguments.

Adding a Widget is writing its declaration and handing it over in those two places; nothing in `src/assistant/`
changes. Document, the second Widget, came that way: what it needed of the Assistant was general (each action is given
what the assistant has seen in the Conversation; an action may tell the model why it is not taken; the one show per
Reply is worded once, for every Widget; a Lookup may take its action its own way, as reading a document gives its
whole text where opening it gives a reference, and its Step is worded from what the assistant has seen too, as
"Reading '<title>'" from the id it is given). We did not build more than that: no registry, and the Widgets are listed
where they are handed over.

## Two levels of story

- A **view story** draws a view on a literal Screen written in the story: every state of the look, with no logic
  running.
- A **page story** runs the real Sessions on Fakes, under the one Storybook decorator, which fills the provider with
  Fakes holding what the story's parameters say. It proves the wiring between Sessions and views, as a person would
  use it.

The end-to-end journeys then prove the same actions against the real server.

## Only edge files touch the Framework and the outside

Every decision is plain code in logic, proven by plain tests; every touch of the network, files, the environment or
TanStack Start and Router is in an edge file. An Adapter is an edge file doing what a type in logic asks, with no
decisions of its own; a Contract test beside that type runs against every implementation and its Fake. In the shell,
only the server's wiring reads settings and chooses Adapters.

The routes are plain data in the shell: one edge file lists which edge file answers at each Address, and the
router's generator writes the route tree beside it. A route file named for its Address (`routes/search.tsx`) could
carry no role, and a folder of them would be the one exception to the rules. A feature's route is an edge file in its
own folder. Only the shell's edge files know Addresses; the provider hands them to Sessions, and views and pages
receive them.

## How it is checked

`task boundaries` reads one list of five entries, one per role (`.dependency-cruiser.cjs`), as an allow-list: an
import or a package no entry allows fails, and the failure names the role and what it may import. A file with no role
in its name fails, and so does a file outside a feature folder: directly in `src/`, or in a folder inside a feature.
`task lint` fails `fetch` or `process` outside edge files, tests included, and a string that starts with `/` in a view
or page.

**Any folder under `src/` is a feature; none is named in the rules.** A folder whose files all carry roles is checked
by those roles, so there is nothing a list of features could add: a new feature is a new folder, and the rules are
never edited to allow it. A list would be one more Guard file change per feature, and a second place for the shape
to be written down.

Three more things sit outside `src/`:

- **The end-to-end suite** (`e2e/`) tests the app as a user meets it, through a browser and HTTP, so it may import
  nothing from `src/` (`task boundaries` checks it too). It keeps its own copy of what it needs, such as the names of
  the Dev switches.
- **The model comparison** (`model-comparison/`) drives an Engine directly, so it may import only logic and edge
  files: it shows no screen.
- **The Guard files** define the rules and the tools: `.dependency-cruiser.cjs`, `Taskfile.yml`, the TypeScript,
  ESLint, Vite, Vitest, Playwright and Storybook config (the Storybook decorator included), `package.json` and
  `pnpm-lock.yaml`, the repo-root tests, and `.claude/settings.json`. `task boundaries` does not check them.

`task check` runs every check every time, whatever changed: lint, boundaries, every unit test, every story and the
end-to-end suite. Choosing among them by what a change touched saved seconds and cost more code than it was worth.

## Ownership, and what `/look-and-feel` may change

Ownership is by role, across every feature: whoever owns the views owns Chakra and the look of every feature, whoever
owns the edge files owns the Framework and the outside. This amends [ADR 0010](./0010-working-modes.md):
`/look-and-feel` may change three roles, named as file patterns, in any feature: views (`*.view.tsx`), pages
(`*.page.tsx`) and their stories (`*.view.stories.tsx`, `*.page.stories.tsx`). It uses the Sessions, and the Screens
they give, as they are. `task look` fails a change that touched anything else (ADR 0010).

## Why features, and not a folder per kind of code

Before this, `src/` had one folder per kind of code, twelve of them, which ADR 0006 called layers: core, shared,
features, clients, server, infrastructure, hooks, components, widgets, pages, app, and fakes for tests. Each listed
the folders and packages it could import. They did their job, keeping the look apart from the logic and the outside
at the edge, but every feature was cut across all of them, so reading one feature meant a map, and adding one meant
touching most of them. Much of the list was plumbing: widgets existed to join hooks to components, core to hold the
types two folders shared.

The roles keep what those folders were for, inside one folder per feature: logic is what core, features and the server
were; a session is a hook; a view is a component; a page joins them, as widgets and pages did; edge is the app, the
clients and infrastructure. Five entries replace twelve, and the Screen says in one type what the props passed from
folder to folder said in pieces.

## Considered options

- **A folder per kind of code** (ADR 0006): what we had, and dropped, for the reasons above.
- **Both shapes side by side** (ADR 0012): how the move was made, one feature at a time, with the old folders allowed
  to import only the roles they listed. Kept only until the last file moved.
- **Naming each feature folder in the rules**: how the move began, when the rules had to tell a feature folder from
  an old one. Dropped once every folder was a feature: see above.
- **The role in a folder** (`search/view/SearchView.tsx`): a feature with few files gains a folder per role; in the
  name, the role shows wherever the file is mentioned, an import or an error.
- **Route files named for their Addresses, registering a feature's route options**: how Search first moved. Dropped
  when the shell moved, as the root route and the routes folder could carry no role.
- **dependency-cruiser's `allowed` rules**: an allow-list too, but every violation is reported as `not-in-allowed`,
  without saying which role's rule it broke. The forbidden rules are generated from the five entries instead, so each
  failure names the role and says what it may import.
- **A `shared` folder for helpers**: the usual dumping ground. A helper is logic, in the feature that owns it or in
  the shell.
