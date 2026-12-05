# 03: You drive the Workspace search too

**User value:** a user can change the search in the Workspace themselves, and the assistant knows what they are
looking at when they ask their next question.

**Blocked by:** 02-assistant-opens-search

## User Stories

**As a** user, **I want** to refine the assistant's search myself, **so that** I don't have to ask for every
change, and the assistant still knows what I see.

Scenario: Typing in the Workspace search
Given the Workspace shows the results for "policy"
When the user changes the box to "report"
Then after a short pause the widget shows "Searching…", then the results for "report"
And no question is sent and the chat does not change

Scenario: The assistant is told on the next question
Given the assistant searched for "policy" and the user then changed the box to "report"
When the user asks "what am I looking at?"
Then the reply says "You're looking at 2 results for "report"." (with the actual count)

Scenario: Nothing open
Given the Workspace has no widget
When the user asks "what am I looking at?"
Then the reply is "I can search the documents for you. Try "search for policy"."

Scenario: Clearing the box
Given the Workspace shows the results for "policy"
When the user clears the box
Then the widget shows "Search the documents"
And asking "what am I looking at?" gets "You're not searching for anything yet."

Scenario: The user's search fails
Given the search fails in the assistant API
When the user changes the box to "report"
Then the widget shows "Search failed, try again" with Retry
And clicking Retry once the API works shows the results for "report"

Scenario: The Workspace survives the user's edit
Given the user changed the box to "report"
When they ask "search for policy"
Then the widget shows "policy" and its results

## Manual Test Steps

1. Run `task dev`, open `/assistant` and ask "search for policy" → the Search widget shows "policy" results.
2. Change the box to "report" → "Searching…", then the "report" results; nothing new appears in the chat.
3. In the network tab → the edit went to the assistant API as a plain request, not a question, and its answer
   carries the results.
4. Ask "what am I looking at?" → "You're looking at N results for "report"."
5. Clear the box → "Search the documents"; ask "what am I looking at?" → "You're not searching for anything yet."
6. Create `.search-fails`, type "report" → "Search failed, try again" with Retry. Delete it and click Retry → the
   results show.
7. Run `task e2e` and `task check` → both pass.

## Decisions

- The user's edits go to the assistant API, never straight to the document search: the API runs the search, stores
  the new Query and results as the Workspace's state, and returns them. The widget shows what the API returns.
- The Workspace's Search session is hosted with an API-backed search in place of the document search, through the
  session's existing injected `search` seam; the 300 ms pause, "Searching…", Retry and Search states work as on
  `/search`. Layer boundaries stay unchanged.
- Editing the Workspace never starts a turn; only sending a question does.
- Each question carries a context snapshot: the open widget and its Query and Search state, as the API holds them.
- Mock script: "what am I looking at?" replies "You're looking at N results for "X"." (or "no results for "X"."),
  "You're not searching for anything yet." when the Query is empty, and the default reply when no widget is open.
