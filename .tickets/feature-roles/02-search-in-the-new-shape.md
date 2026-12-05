# 02: Search in the new shape

**User value:** a person can read all of Search in one folder, see it as stories at two levels, and watch the check
refuse a file that breaks its role.

**Blocked by:** None

**Prototype:** None

## User Stories

**As a** person reading the code, **I want** everything about Search in one folder, each file named for its role,
**so that** I can follow the feature top to bottom without a map.

Scenario: One folder
Given the repo after this ticket
When I open the Search folder under `src/`
Then I find every Search file there, each with one of five roles in its name: logic, session, view, page or edge
And no Search file is left in the old Layer folders

Scenario: The Screen is written down once
Given the Search logic
When I look for what the Search screen offers
Then I find one type, the Search Screen: the Search state, and the actions a person can take, search and retry
And each action is described in words, in a form the assistant can later read

**As a** product person, **I want** to see each Search state on its own and the whole of Search working, **so that** I
can judge the look and the behaviour separately.

Scenario: A view story shows one state
Given Storybook is open
When I open a Search view story
Then I see one Search state: the prompt, searching, results, no results, or failed with Retry
And typing in the box changes nothing else on screen

Scenario: A page story works
Given Storybook is open
When I open the Search page story and type a Query
Then I see "Searching…" and then the documents the story's fake data holds for that Query

Scenario: A page story can fail
Given the Search page story whose searches fail
When I type a Query
Then I see "Search failed, try again" with Retry

**As a** user of the app, **I want** Search to behave exactly as before, **so that** nothing I rely on changed.

Scenario: The app is unchanged
Given the app is running
When I search at `/search`, share a link with a Query, and retry a failed search
Then everything looks and behaves as it did before this ticket

Scenario: Search in the Workspace is unchanged
Given a Conversation where the assistant opened Search in the Workspace
When I change the Query there
Then it behaves as it did before this ticket

**As a** person relying on the rules, **I want** the check to fail a file that breaks its role, **so that** the shape
holds without review.

Scenario: A view reaches for a session
Given a Search view that imports a session
When I run `task boundaries`
Then it fails, naming the file, the import, and what a view may import

Scenario: Logic reaches outside
Given a Search logic file that uses `fetch`, the environment, a Node built-in or any package
When I run `task check`
Then it fails, saying only edge files may

Scenario: A file with no role
Given a file in the Search folder whose name carries no role
When I run `task boundaries`
Then it fails, saying the file has no role

Scenario: The old Layers still hold
Given a file in an old Layer folder that breaks that Layer's rule
When I run `task boundaries`
Then it fails as it did before

## Manual Test Steps

1. Open the Search folder under `src/` → every file name ends in a role; reading logic, session, view, page, edge in
   that order explains Search without opening another folder (the Assistant's use of it aside).
2. Run `pnpm storybook` and open the Search view stories → one story per Search state, none reacting to typing.
3. Open the Search page story and type a Query the story has data for → "Searching…", then results.
4. Run `task dev`, open `/search?q=policy` → results show; clear the box → the prompt shows; the URL follows.
5. Run `SEARCH_FAILS=1 task dev`, search → "Search failed, try again" and Retry.
6. Add `import { useSearch } from` the session to a Search view and run `task boundaries` → it fails, naming the rule.
7. Add a file `src/search/helper.ts` and run `task boundaries` → it fails, saying the file has no role.
8. Run `task e2e` with `e2e/` unedited → it passes.

## Decisions

- One folder per feature under `src/`; the role is in the file name; a feature may have several files of one role.
- The five roles and what each may import: logic (logic); session (logic, sessions, React, TanStack Query); view
  (views, types); page (views, sessions, types); edge (anything).
- A Screen is state plus the actions a person can take. A Session is a hook that gives a live Screen; a View takes a
  Screen as props; a Page calls Sessions and arranges Views.
- A view may hold state about the look with React's own `useState`, and nothing else.
- A session reaches the outside only through what one provider at the top hands it: the real things in the app,
  Fakes in stories and tests. One Storybook decorator serves every page story.
- A session takes per-page settings as options, such as the starting Query and a callback when it changes; the route
  hands them to the page as props, and the session never learns of the URL.
- A role may import the same role from another feature.
- Stories have two levels: a view story on a literal Screen, a page story running real Sessions on Fakes.
- The allow-list stays: a file with no role fails, and only edge files may use `fetch`, the environment, Node or the
  Framework.
- Search's server answer is logic; its server function, route and document Adapter are edge. The router reads routes
  only from `src/app/routes/`, so `search.tsx` there only registers the route options Search's edge file exports.
- `main` holds both shapes until ticket 07, each under its own rules.
- Nothing a user sees changes: the end-to-end journeys pass unedited.
- The decision is recorded in a new ADR when this ticket lands; ticket 07 completes it.
