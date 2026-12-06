# 02: Read a document inside the Workspace's Search

**User value:** a person can open a result of the Search the assistant showed them in the Workspace, read it there,
and ask the assistant about the document they are reading.

**Blocked by:** `01-read-a-document-on-search`

**Prototype:** None

## User Stories

**As a** person working with the assistant, **I want** to read a result of the search it showed me without leaving
the chat, **so that** I can check it and ask about it in the same place.

Scenario: Opening a result in the Workspace
Given the assistant showed Search for "report" in the Workspace
When I click "Incident Report: Website Outage"
Then the Workspace shows that document, its title, type and formatted text, in place of the results
And a "Back to results" button

Scenario: Back to results
Given a document is open in the Workspace's Search
When I click "Back to results"
Then the Workspace shows the results for "report" again

Scenario: The assistant knows what I'm reading
Given I opened "Incident Report: Website Outage" in the Workspace's Search
When I ask "what is this about?"
Then the assistant answers knowing I'm reading that document, from its title and summary

Scenario: The assistant's new search
Given I opened a document in the Workspace's Search before asking my Question
When the assistant shows a new search
Then the Workspace shows the new search's results, and the document is closed

Scenario: The assistant's search while I'm reading
Given the assistant is replying
When I open a document in the Workspace's Search, and the assistant then shows a new search
Then the Workspace keeps the document I opened
And a Proposal says the assistant wants to change the search, which I can apply or dismiss

Scenario: Reopening the Conversation
Given I left a Conversation with a document open in its Workspace's Search
When I reopen that Conversation later
Then its Workspace shows the same document, with "Back to results"

Scenario: The document can't be loaded
Given loading documents fails (`documents.fails` is on)
When I click a result in the Workspace's Search
Then the Workspace says the document couldn't be loaded, with "Try again"

## Manual Test Steps

1. Run `task dev`, open the Assistant, ask "search for report" → Search opens in the Workspace with results.
2. Click "Incident Report: Website Outage" → the document replaces the results, with "Back to results".
3. Ask "what is this about?" → the reply shows the assistant knows it's the outage report.
4. Click "Back to results" → the results for "report" show again.
5. Open the document again, then ask "search for policy" → the Workspace shows the policy results; the document is
   closed.
6. With `ASSISTANT_SLOW=1 task dev`, ask "search for policy", and while it replies open a result → the document stays,
   and a Proposal offers the assistant's search; dismiss it → the document is still open.
7. Leave the Conversation with a document open, open another, come back → the document is still open.
8. With `DOCUMENTS_FAILS=1 task dev`, click a result in the Workspace → "couldn't be loaded" with "Try again".

## Decisions

- Opening a document in the Workspace's Search is the user's Edit: which document is open becomes part of Search's
  state as a Widget, so the assistant sees it, and "whoever changed it last keeps it" applies as for the Query.
- The Workspace still holds one Widget: the document opens inside Search, not as a Widget of its own.
- What the assistant is told is a reference, never the whole text: Search's description as today, followed by
  `Reading Document: "<title>". <summary>`.
- Search's own description (its Query and every result) is unchanged in this epic.
- The assistant's new search closes the open document, or becomes a Proposal if the user changed the Widget while it
  replied; applying the Proposal shows the assistant's search with no document open.
- Uses the same document view as the /search panel (ticket 01), with "Back to results" in place of the close button.
