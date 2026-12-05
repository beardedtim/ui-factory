# A feature is one folder, and each file's role is in its name

A feature's code lives in one folder under `src/` (Search is `src/search/`, the Assistant `src/assistant/`), so a
reader follows it top to bottom without a map. Every file there carries one of five roles in its name, before its extension and before `.test`,
`.stories` or `.contract` (`SearchView.view.tsx`, `search.logic.test.ts`). The role says what the file may import:

| Role | What it is | May import |
| --- | --- | --- |
| logic | Plain code: types, rules, the server's answers, and the Screen | logic; no package, no Node built-in, no `fetch`, no environment |
| session | A hook that gives a live Screen | logic, sessions; React, TanStack Query |
| view | Takes a Screen as props and draws it; may keep state about the look with `useState` | views, types from logic; React, Chakra |
| page | Calls Sessions and arranges Views | views, sessions, types from logic; React, Chakra |
| edge | Server functions, routes, Adapters: whatever touches the framework or the outside | anything |

A role may always import the same role, in its own feature or another. A **Screen** is a feature's state plus the
actions a person can take on it, each described in words beside its type (`searchActions`), so an assistant can later
read them. A Session reaches the outside only through what one provider at the top hands it (`SearchOutside`): the
real things in the app, Fakes in stories and tests. A Session takes per-page settings, such as the starting Query and
a callback when it changes, as options: the route hands them to the page as props, and the Session never learns of
the URL. Stories have two levels: a view story on a literal Screen, and a page story running real Sessions on Fakes,
under the one Storybook decorator (`.storybook/withOutside.tsx`), which reads what the Fakes hold from the story's
parameters. The decorator is Storybook config, a Guard file (ADR 0006), so `task boundaries` does not check it.

`task boundaries` keeps it as an allow-list, like [ADR 0006](./0006-layers.md): a file in a feature folder with no
role fails, and so does any import its role does not allow, the old Layers included; only edge files may use the
framework. `task lint` fails `fetch` or `process` outside edge files. A text file that code reads carries its role like any
other (`assistantSystemPrompt.logic.md`). The feature folders are listed in
`.dependency-cruiser.cjs` and `eslint.config.js`.

## Why roles, not Layers

A Layer cut every feature into eleven folders, so reading one feature meant a map. The roles keep what the Layers
were for, the look apart from the logic and the outside kept at the edge, inside one folder. Ownership stays by role
across every feature: whoever owns the views owns the look of every feature.

## While both shapes stand

`main` holds both shapes until the old Layers are gone (feature-roles ticket 07, which completes this ADR and replaces
0006). Each shape keeps its own rules. An old Layer may import from a feature folder only the roles its entry lists
(`fromFeatures`, by default logic; hooks also sessions, widgets also views, the app everything). The other way, only
edge files may import an old Layer, but for logic, which may import core, where the Assistant's types wait for ticket
05, and the server, where the Dev switches wait for ticket 03: neither may use a package or a Node built-in. The Assistant's server side
is in its folder (the Assistant API's answers, the Engines, the model's input and the Conversation store as logic; the
Adapter that asks a model, the choice of Engine from the settings and the HTTP routes as edge), and its screens are
still in the old Layers. An API route's handlers are an edge file too (`assistantApiRoutes.edge.ts`), and the file under
`src/app/routes/` only registers them. The router reads
routes only from `src/app/routes/`, so a feature's route options are an edge file, and the file there only registers
them: `createFileRoute('/search')(searchRoute)`.

## Considered options

- **Virtual file routes**, to put the route file itself in the feature folder: a new dependency and a hand-kept route
  tree, for one line.
- **The role in a folder** (`search/view/SearchView.tsx`): a feature with few files gains a folder per role; in the
  name, the role shows wherever the file is mentioned, an import or an error.
