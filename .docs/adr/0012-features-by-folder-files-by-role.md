# A feature is one folder, and each file's role is in its name

> Superseded by [ADR 0013](./0013-features-and-roles.md), which holds everything here that is still true. This was
> the record while the features moved, one at a time, and both shapes stood. What follows is history.

A feature's code lives in one folder under `src/` (Search is `src/search/`, the Assistant `src/assistant/`), so a
reader follows it top to bottom without a map. What belongs to no feature, the shell, is one more such folder
(`src/shell/`): the header, the nav, the home page, the Manifest, the Addresses, the Dev switches, the router, the
routes and the server's wiring. Every file in a feature folder carries one of five roles in its name, before its
extension and before `.test`, `.stories` or `.contract` (`SearchView.view.tsx`, `search.logic.test.ts`). The role says
what the file may import:

| Role | What it is | May import |
| --- | --- | --- |
| logic | Plain code: types, rules, the server's answers, and the Screen | logic; no package, no Node built-in, no `fetch`, no environment |
| session | A hook that gives a live Screen | logic, sessions; React, TanStack Query |
| view | Takes a Screen as props and draws it; may keep state about the look with `useState` | views, types from logic; React, Chakra, and what formats a Reply's markdown (react-markdown, remark-gfm, remend) |
| page | Calls Sessions and arranges Views | views, sessions, types from logic; React, Chakra |
| edge | Server functions, routes, Adapters: whatever touches the framework or the outside | anything |

A role may always import the same role, in its own feature or another. A **Screen** is a feature's state plus the
actions a person can take on it, each described in words beside its type (`searchActions`), so an assistant can later
read them. A Session reaches the outside only through what one provider at the top hands it (the shell's `Outside`,
which holds the Manifest, the Addresses, what Search searches with and the Assistant API): the real things in the app, where the root
route fills it, Fakes in stories and tests. A Session takes per-page settings, such as the starting Query and
a callback when it changes, as options: the route hands them to the page as props, and the Session never learns of
the URL. Stories have two levels: a view story on a literal Screen, and a page story running real Sessions on Fakes,
under the one Storybook decorator (`.storybook/withOutside.tsx`), which reads what the Fakes hold from the story's
parameters. The fake Assistant API has switches a story pulls as it plays, so a loader beside the decorator makes it
afresh for each story, and the play function reaches it as `loaded.assistant`. Screens nest: the Assistant Screen
carries a Search Screen for the Workspace, from a Search session the Assistant's own Session drives
(`useSearchWith`), and the Assistant's view shows it with Search's view. The decorator is Storybook config, a Guard file (ADR 0006), so `task boundaries` does not check it.

`task boundaries` keeps it as an allow-list, like [ADR 0006](./0006-layers.md): a file in a feature folder with no
role fails, and so does any import its role does not allow, the old Layers included; only edge files may use the
framework. `task lint` fails `fetch` or `process` outside edge files. A text file that code reads carries its role like any
other (`assistantSystemPrompt.logic.md`). The feature folders are listed in
`.dependency-cruiser.cjs` and `eslint.config.js`.

## The routes are plain data in the shell

A route file named for its Address (`routes/search.tsx`) cannot carry a role, and a folder of them would be the one
place the rules need an exception. So the shell lists the routes itself (`src/shell/routes.edge.ts`): which edge
file answers at each Address, as the router's virtual file route config, written as plain data. `vite.config.ts`
names that file to the router's generator, which writes the route tree beside it (`routeTree.gen.edge.ts`). A
feature's route is an edge file in its own folder (`src/search/searchRoute.edge.tsx`). In the shell, only the
server's wiring reads settings and chooses Adapters (`wiring.server.edge.ts`, which keeps `.server` in its name:
the framework's import protection denies such files to the browser's code).

## Why roles, not Layers

A Layer cut every feature into eleven folders, so reading one feature meant a map. The roles keep what the Layers
were for, the look apart from the logic and the outside kept at the edge, inside one folder. Ownership stays by role
across every feature: whoever owns the views owns the look of every feature.

## While both shapes stand

Every file under `src/` is now in a feature folder: Search, the Assistant and the shell. The old Layers' rules, and
what they say of the feature folders (`fromFeatures`), still stand in `.dependency-cruiser.cjs` and `eslint.config.js`,
with nothing left to check, until feature-roles ticket 07 removes them, completes this ADR and replaces 0006. No role
but edge may import an old Layer. The Assistant's routes, its page and its own API's four, are edge files in its
folder, listed in the shell's routes like any other.

## Considered options

- **Route files named for their Addresses, registering a feature's route options** (`src/app/routes/search.tsx`:
  `createFileRoute('/search')(searchRoute)`): how Search first moved. Dropped when the shell moved, as the root route
  and the routes folder could carry no role. The virtual file route config needs no new dependency when written as
  plain data, and the hand-kept route tree is a line per route.
- **The role in a folder** (`search/view/SearchView.tsx`): a feature with few files gains a folder per role; in the
  name, the role shows wherever the file is mentioned, an import or an error.
