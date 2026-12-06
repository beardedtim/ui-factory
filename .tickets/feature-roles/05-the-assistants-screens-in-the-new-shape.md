# 05: The Assistant's screens in the new shape

**User value:** a person can read the chat, the history and the Workspace as Sessions, Views and one Page, and open
them as stories at both levels.

**Blocked by:** `03-the-shell-in-the-new-shape`, `04-the-assistants-server-side-in-the-new-shape`

**Prototype:** None

## User Stories

**As a** person reading the code, **I want** the Assistant's screens in its folder under the five roles, **so that**
the whole feature reads top to bottom.

Scenario: One folder
Given the repo after this ticket
When I open the Assistant's folder
Then I find its logic, sessions, views, page and edge there
And the old `hooks`, `components`, `widgets`, `pages`, `features`, `clients`, `core` and `fakes` folders hold nothing
of the Assistant

Scenario: The Screens are written down
Given the Assistant's logic
When I look for what its screens offer
Then I find the Assistant Screen, with the Conversation, the Workspace, the open Proposal, and ask, stop, retry,
apply and dismiss, and the history's Screen, with the Conversations and open, rename and delete

Scenario: The Workspace holds a Search Screen
Given the Assistant Screen
When the assistant has opened Search in the Workspace
Then the Workspace part of the Screen carries a Search Screen, and the Assistant's view shows it with Search's own view

**As a** product person, **I want** the Assistant's screens as stories at two levels, **so that** I can restyle any
part and try the whole.

Scenario: View stories
Given Storybook is open
When I open the Assistant's view stories
Then I see each state on its own: an empty Conversation, a Reply being written, Steps and Thinking, a failed Reply,
a Conversation that cannot be loaded, the history list, an empty Workspace, a Workspace with Search, and an open
Proposal

Scenario: The page story works
Given the Assistant page story
When I ask a Question
Then the fake assistant's Reply streams in, and I can stop it, retry, open the Workspace, and apply or dismiss a
Proposal

**As a** product person, **I want** to build a new page from Sessions that exist, **so that** I can try a new
experience without engineering.

Scenario: Two Sessions side by side
Given a new page file that calls the Search Session and the Assistant Session and arranges their views
When I add a page story for it
Then both work in the story, each on its own, and `task boundaries` passes

**As a** user of the app, **I want** the Assistant to behave exactly as before.

Scenario: The app is unchanged
Given the app is running
When I follow every Assistant journey: ask, stop, retry, reopen, rename, delete, search in the Workspace, apply and
dismiss a Proposal
Then everything looks and behaves as it did before this ticket

## Manual Test Steps

1. Open the Assistant's folder → logic, session, view, page and edge files, and nothing of the Assistant elsewhere.
2. Run `pnpm storybook`, open the Assistant's view stories → one state each, none reacting.
3. Open the Assistant page story, ask "search for policy" → the Reply streams and Search opens in the Workspace;
   change the Query there → the results follow.
4. In a scratch file, write a page that calls both Sessions and shows both views, with a page story → both work; run
   `task boundaries` → it passes. Delete the scratch files.
5. Run `task dev` and repeat step 3 in the app.
6. Run `task check` with `e2e/` unedited → it passes.

## Decisions

- Views take their Screen as props only; the Assistant page hands each section its part of the Screen.
- A page is the one place that calls Sessions; product may edit views, pages and stories, and call Sessions as they
  are.
- Mixing Sessions side by side is product's. One Session driving another is behaviour, built into a Session by
  engineering, so asking for it is a handoff.
- Screens nest: the Assistant's Screen carries a Search Screen for the Workspace.
- The old interactive widget stories become page stories; the four `with*` decorators give way to the one provider.
- The Assistant API keeps its one Fake and its Contract test.
- The Workspace still knows Search by hand after this ticket; ticket 06 makes that a declaration.
- Nothing a user sees changes: the end-to-end journeys pass unedited.
- The view role may use react-markdown, remark-gfm and remend, as the components Layer could: ChatMessages formats a
  Reply's markdown, and only a view may draw. No other role gains a package.
- Two Sessions, each a hook: `useConversations` gives the history's Screen and the Conversation at the address,
  `useAssistant` the Assistant Screen of one Conversation. The page starts the second from the first, afresh for each
  Conversation (a `key`), as a hook cannot be restarted from inside.
- The Assistant API reaches the Sessions through the one provider, so the root route asks for its base URL beside the
  Manifest, once, where the Assistant's route asked before.
- The Search Screen in the Workspace comes from a Search session the Assistant's Session drives (`useSearchWith`):
  handed what it searches with and a cache of its own, and restarted each time a Widget is sent.
- A page story reaches the fake Assistant API's switches as `loaded.assistant`: a Storybook loader makes the Fake afresh
  for each story from `parameters.assistant`.
- `onStart` hears of a new Conversation also when its Session is gone; the Conversations Session, which knows what is
  on screen, decides whether the address moves.
