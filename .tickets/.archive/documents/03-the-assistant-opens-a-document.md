# 03: The assistant opens a document for you

**User value:** a person can ask the assistant to show them a document, and it opens in the Workspace beside the chat.

**Blocked by:** `01-read-a-document-on-search`

**Prototype:** None

## User Stories

**As a** person working with the assistant, **I want** it to open the document I'm asking about, **so that** I can
read it beside its answer without searching for it myself.

Scenario: Opening a document it found
Given the assistant found "Incident Report: Website Outage" in a search in this Conversation
When I ask "show me the outage report"
Then the Workspace shows that document, its title, type and formatted text, under the heading "Document"
And it replaces whatever the Workspace showed before
And there is no close or back button

Scenario: Only one thing per answer
Given I ask "search for report and open the outage report"
When the assistant replies
Then the Workspace shows only one of them: the search or the document
And the assistant says it can show only one at a time

Scenario: A document it hasn't found
Given the assistant has not found a document in this Conversation
When it tries to open one
Then nothing opens, and it tells me it hasn't found that document

Scenario: Opening while I changed the Workspace
Given the assistant is replying
When I change the search in the Workspace, and the assistant then opens a document
Then the Workspace keeps my search
And a Proposal says "The assistant wants to open 'Incident Report: Website Outage'"
And applying it opens the document; dismissing it keeps my search

Scenario: The assistant knows what is open
Given the Workspace shows the document "Incident Report: Website Outage"
When I ask "what is this?"
Then the assistant answers knowing that document is open, from its title and summary

Scenario: Reopening the Conversation
Given I left a Conversation with a document open in its Workspace
When I reopen it later
Then its Workspace shows the same document under "Document"

Scenario: The document can't be loaded
Given loading documents fails (`documents.fails` is on)
When the assistant tries to open a document
Then nothing opens, and the assistant tells me it couldn't open it

## Manual Test Steps

1. Run `task dev`, open the Assistant, ask "search for report" → Search shows the outage report among the results.
2. Ask "show me the outage report" → the Workspace heading reads "Document" and shows the report; Search is gone; no
   close or back button.
3. Ask "what is this?" → the reply shows the assistant knows it's the outage report.
4. In a new Conversation, ask "open the outage report" before any search → the assistant searches first or says it
   hasn't found it; nothing opens until it has found it.
5. With `ASSISTANT_SLOW=1 task dev`: show a search, then ask "open the outage report" and change the search while it
   replies → a Proposal "The assistant wants to open 'Incident Report: Website Outage'"; apply → the document opens.
6. Leave the Conversation, open another, come back → the document is still open.
7. With `DOCUMENTS_FAILS=1 task dev`, after a search ask to open a document → nothing opens; the assistant says it
   couldn't.

## Decisions

- Document is the app's second Widget: the assistant opens it in the Workspace, by the heading "Document"; the
  document's title is shown at the top of its content, as in the /search panel.
- The Workspace holds one Widget: opening a document replaces Search. No tabs, no going back; the user can ask for the
  search again.
- "Only one show per Reply" is one limit across every Widget.
- The Document Widget is always on wherever the Assistant is: Documents is core, not in the Manifest.
- The assistant opens only documents it has found in this Conversation, by the document, never by a guessed title.
  This rule must be easy to change.
- "Found" means found anywhere in this Conversation, whoever searched: what its Workspace showed (a search the user
  typed, or a document they opened there themselves, counts as much as the assistant's own), and what the assistant
  found searching out of sight, earlier in the same Reply included.
- The user can't Edit the Document Widget: it has no close or back button.
- What the assistant is told about it is a reference, never the whole text: `Reading Document: "<title>". <summary>`.
- A change the user made while the assistant replied wins, and the open becomes a Proposal, as for Search.
- Uses the same document view as the /search panel (ticket 01).
- This is the ticket where a second Widget exists; ADR 0013's "no second Widget until a feature needs one" is met here,
  and still no registry.
