# 05: The assistant searches for people without a Search page

**User value:** a person whose Manifest doesn't include Search can still have the assistant find documents, read them,
and open them in the Workspace.

**Blocked by:** `03-the-assistant-opens-a-document`

**Prototype:** None

## User Stories

**As a** person who has the Assistant but not Search, **I want** the assistant to find and show me documents,
**so that** I get to what I need without a search page of my own.

Scenario: No Search page
Given my Manifest lists the Assistant but not Search
When I look at the app
Then there is no Search link in the navigation, and /search isn't available to me

Scenario: The assistant still finds and opens documents
Given my Manifest lists the Assistant but not Search
When I ask "show me the outage report"
Then the reply shows the assistant searching out of sight, as a Step
And the Workspace opens the document under "Document"

Scenario: The assistant never shows Search
Given my Manifest lists the Assistant but not Search
When I ask "search for report"
Then the assistant searches out of sight and tells me what it found
And the Workspace never shows Search

Scenario: With Search, nothing changes
Given my Manifest lists both Search and the Assistant
When I ask "search for report"
Then Search shows in the Workspace, as before

## Manual Test Steps

1. Run `task dev` with a Manifest listing only the Assistant → no Search link; /search isn't available.
2. Ask "show me the outage report" → a search Step, then the document opens under "Document".
3. Ask "search for policy" → a search Step and an answer listing what it found; the Workspace doesn't show Search.
4. Ask "what does the travel policy say?" → it reads the document (ticket 04) and answers.
5. With a Manifest listing Search and the Assistant → asking to search shows Search in the Workspace as before.

## Decisions

- The Manifest's Search entry turns on only the user's Search: the /search page and its navigation link.
- The assistant always searches out of sight, whatever the Manifest says.
- The assistant shows the Search Widget only to people whose Manifest lists Search.
- Documents stay always on (tickets 01, 03): the assistant opens and reads documents for anyone with the Assistant.
- The Manifest gets no separate entry for the assistant's searching.
- Each run of the app gets its own Manifest file (the committed fixture is not edited for a test).
