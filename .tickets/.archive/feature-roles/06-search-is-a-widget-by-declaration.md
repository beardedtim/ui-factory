# 06: Search is a Widget by declaration

**User value:** the assistant opens and changes Search in the Workspace exactly as today, from one declaration in
Search, so the next feature becomes a Widget without touching the Assistant.

**Blocked by:** `05-the-assistants-screens-in-the-new-shape`

**Prototype:** None

## User Stories

**As a** person reading the code, **I want** one place that says what the assistant can do with Search, **so that**
"what can the assistant do here?" has a one-file answer.

Scenario: One declaration
Given the Search folder
When I look for how Search becomes a Widget
Then I find one declaration: the Widget's name, and each action of the Search Screen the assistant may take, described
in words the model reads

Scenario: Nothing about Search in the Assistant
Given the Assistant's folder
When I search it for Search's name, its Query, or its tools
Then I find none outside tests and stories

**As a** user, **I want** the assistant to do with a Widget only what I could do by hand, **so that** nothing happens
there that I couldn't have done or undone.

Scenario: The assistant's tools are the Screen's actions
Given a Conversation
When the assistant shows a search
Then the Workspace shows Search with the assistant's Query and results, as if I had typed that Query

Scenario: The assistant sees what I see
Given Search is open in the Workspace and I changed the Query
When I ask a Question about what I'm looking at
Then the Reply reflects my Query and its results

Scenario: My change is an Edit
Given Search is open in the Workspace
When I type a new Query
Then the results follow, and no Turn starts

Scenario: A clash becomes a Proposal
Given the assistant is replying
When I change the Query, and the assistant then wants a different one
Then my Query stays, and a notice offers the assistant's change to apply or dismiss

Scenario: A Widget the app doesn't have
Given the Assistant API sends a Widget the app has no declaration for
When the Event arrives
Then the Workspace stays as it was

Scenario: The Manifest turns it on
Given a user whose Manifest leaves out Search
When the assistant replies
Then the assistant has no Search tools and opens no Search Widget

Scenario: The Workspace names its Widget
Given Search is open in the Workspace
When I look at the Workspace
Then its heading and the Proposal's wording come from Search's declaration, and read as they do today

## Manual Test Steps

1. Open the Search folder → one declaration names the Widget and describes its actions.
2. Search the Assistant's folder for "search" → matches only in tests, stories and the system prompt's general
   wording, if any.
3. Run `task dev`, ask "search for policy" → Search opens in the Workspace with results.
4. Type a new Query in the Workspace → the results follow; no new Turn appears in the chat.
5. Run `ASSISTANT_SLOW=1 task dev`, ask "search for policy", and change the Query while the Reply is running → a
   Proposal notice appears; Apply sets the assistant's Query, Dismiss keeps yours.
6. Run `FEATURES=assistant task dev`, ask "search for policy" → the assistant opens no Search Widget.
7. Run `task check` with `e2e/` unedited → it passes.

## Decisions

- A liquid feature is the same View on the same Session, which the assistant can also open in the Workspace, see as
  the user sees it, and act on as the user could, while the user can still change it.
- The assistant's tools for a Widget are exactly the declared actions of its Screen: it can do nothing a person
  could not do by hand.
- Engineering writes the declaration, which makes a feature able to be liquid; the Manifest turns it on for a user.
- The liquid unit is one Session with its View; the Workspace keeps one spot for one Widget.
- Edits and Proposals follow one rule for every Widget, written once: the rule is about who changed the Widget last.
- The Assistant API's Events on the wire (ADR 0001) keep their shape.
- A second liquid Widget is out of scope: it is the next epic, and the test of this ticket.
- Built: the declaration is `src/search/searchWidget.logic.ts` (`searchWidget`); the Assistant's types for it are in
  `src/assistant/widget.logic.ts`. The shell hands it over in two places: the server's wiring, as served
  (`servedSearchWidget`), and the root route, with what draws it (`SearchWidget.page.tsx`). A Widget's name is its
  feature's id.
- The Manifest turns a Widget on in the app's own Assistant API, where the assistant's tools are: the server's wiring
  keeps only the Widgets the Manifest names. The browser draws any Widget the app has a declaration for, whatever
  the Manifest says: another Assistant API decides for itself what it opens (ADR 0001), and the journey "Events the UI
  does not know, from another assistant" runs with `FEATURES=assistant` and expects Search in the Workspace.
- The tool descriptions the model read before the ticket are kept, word for word, under the Screen's action `search`;
  `retry` is not declared, so the assistant cannot retry. `searchActions` stays the words for a person.
- A Lookup is a declared action taken out of sight, as a Step: the declaration says which actions may be (`looksUp`).
  So the Lookup is Search's too, and a Manifest without Search leaves the assistant no Lookup either.
- What the Assistant said of Search moved to Search: the part of the system prompt about its tools
  (`searchWidgetGuidance.logic.md`, added to the prompt while Search is on; the prompt the model gets is unchanged),
  and the part of the mock assistant's script that tries Search (`searchScript.logic.ts`: "search for", "research",
  "think first", "what am I looking at?"), which the wiring gives the scripted Engine, so a production build has
  none of it.
- The Assistant Screen no longer carries a Search Screen: its Workspace holds the Widget's state and the user's Edit,
  and the Widget draws itself from them with its own Session and View, afresh each time it is sent (so
  `useSearchWith` lost `restart`).
- Contract tests count as tests for "nothing about Search in the Assistant": they try the Assistant with Search.
- Without Search, the script's default Reply is 'I have nothing to show you here yet. Try "show me formatting".'
- The model is told `Use <tools>, with the arguments it asks for.` when it misuses a tool, where it was told
  `…, with a query.`
