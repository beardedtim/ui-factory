# 02: The assistant opens Search in the Workspace

**User value:** a user can ask the assistant to search, and the assistant opens the Search widget in the Workspace
showing the results, so the assistant can drive the UI and not just talk.

**Blocked by:** 01-ask-the-assistant

## User Stories

**As a** user, **I want** the assistant to open a search for me, **so that** I see the documents it talks about.

Scenario: The assistant opens Search
Given the user is on `/assistant` with the Workspace collapsed
When they ask "search for policy"
Then the Workspace expands and shows the Search widget with "policy" in the box and the matching documents, each
with title, type and snippet
And the reply says "I found 3 documents for "policy"." (with the actual count)

Scenario: Asking with "find"
Given the user is on `/assistant`
When they ask "find report"
Then the Workspace shows the Search widget with "report" and its results

Scenario: The assistant changes the search
Given the Workspace shows the results for "policy"
When the user asks "search for report"
Then the same Search widget now shows "report" and its results, in place of "policy"

Scenario: No matches
Given the user is on `/assistant`
When they ask "search for zzzz"
Then the Workspace shows the Search widget with "No results for "zzzz""
And the reply says "I found no documents for "zzzz"."

Scenario: Same results as the Search page
Given the user asked "search for policy" in the Assistant
When they open `/search?q=policy` in another tab
Then they see the same documents

Scenario: The user collapses the Workspace
Given the Workspace shows the results for "policy"
When the user collapses the Workspace and expands it again
Then it still shows "policy" and its results

**As a** developer, **I want** Workspace events routed by widget name and unknown ones ignored, **so that** new
widgets and events can be added without touching the streaming code or breaking older UIs.

Scenario: An event for an unknown widget
Given the assistant API sends a Workspace event for a widget the UI does not have
When the reply arrives
Then the reply text still shows and the Workspace is unchanged

Scenario: An unknown event type
Given the assistant API sends an event type the UI does not know
When the reply arrives
Then the reply text still shows and nothing else changes

## Manual Test Steps

1. Run `task dev`, open `/assistant` and ask "search for policy" → the Workspace expands, the Search widget shows
   "policy" and its documents, and the reply gives the count.
2. Open `/search?q=policy` in another tab → the same documents.
3. Ask "find report" → the widget now shows "report" and its results.
4. Ask "search for zzzz" → "No results for "zzzz"" in the widget, and "I found no documents for "zzzz"." in the
   chat.
5. Collapse and expand the Workspace → the widget and its results are unchanged.
6. In the network tab, check the stream for "search for policy" → a Workspace event carrying the widget name, the
   Query and the results.
7. Run `task e2e` and `task check` → both pass; the tests cover the unknown widget and unknown event cases against a
   fake API.

## Decisions

- The Workspace has one widget spot. Only Search exists, and only the assistant opens widgets; the user cannot open
  one themselves.
- The API is the single source of truth for each conversation's Workspace: the open widget, its Query and its
  results.
- The assistant changes the Workspace with an event carrying the whole widget state, e.g.
  `workspace.update {widget: "search", query, results}`. The widget shows exactly that; the UI does not run its own
  search for it. Results come through the stream because what a "search" is belongs to the API.
- Workspace events are routed by widget name to the widget that handles them. An unknown widget's event is ignored,
  and so is any unknown event type; the rest of the reply still shows.
- The Workspace's Search widget renders a Search state, as on `/search`; the API may send any results in that shape.
- The mock searches with the existing documents fixture, so the Assistant and `/search` agree for the same Query.
- Mock script: "search for X" or "find X" (any case) opens Search with Query X and replies "I found N documents for
  "X"." or "I found no documents for "X".".
- The Workspace expands when the assistant opens or changes a widget.
- The `/search` page is unchanged and keeps using the document search directly.
- Add the Workspace events to the ADR, and record Widget in `.docs/GLOSSARY.md`.
