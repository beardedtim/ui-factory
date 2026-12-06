# 04: The assistant reads a document to answer

**User value:** a person can ask what a document says and get an answer from its whole text, not just its snippet.

**Blocked by:** `03-the-assistant-opens-a-document`

**Prototype:** None

## User Stories

**As a** person working with the assistant, **I want** it to read a document before answering about it, **so that**
its answer comes from the whole document.

Scenario: Reading out of sight
Given the assistant found "Incident Report: Website Outage" in this Conversation
When I ask "what does the outage report say?"
Then the reply shows a Step "Reading 'Incident Report: Website Outage'", then "Read 'Incident Report: Website Outage'"
And the answer uses what is in the document's text beyond its snippet
And the Workspace is unchanged

Scenario: Reading what is open
Given the Workspace shows a document, as its own Widget or inside Search
When I ask a detail that only its full text holds
Then the assistant reads it, with a "Reading…" Step, and answers from it

Scenario: A document it hasn't found
Given the assistant has not found a document in this Conversation
When it tries to read one
Then it reads nothing and says it hasn't found that document

Scenario: The document can't be read
Given loading documents fails (`documents.fails` is on)
When the assistant reads a document
Then the Step says "Couldn't read 'Incident Report: Website Outage'"
And the assistant tells me it couldn't read it, and answers as best it can

## Manual Test Steps

1. Run `task dev`, ask "search for report", then "what does the outage report say?" → a Step "Reading '…'" turns
   into "Read '…'"; the answer has details not in the search snippet; the Workspace still shows Search.
2. Ask to open it, then ask a detail from deep in its text → a Reading Step, then the right answer.
3. With `DOCUMENTS_FAILS=1 task dev`, after a search ask what a document says → the Step reads "Couldn't read '…'";
   the assistant says it couldn't read it.

## Decisions

- Reading is a Lookup: the assistant reads the document out of sight, as a Step, and the Workspace never changes.
- The Step's words: running "Reading '<title>'", done "Read '<title>'", failed "Couldn't read '<title>'".
- The same "only documents it has found" rule as opening (ticket 03), and as easy to change.
- A document it hasn't found shows no Step: the assistant says it hasn't found that document and offers to search. A
  "Couldn't read" Step is only for a document it found but couldn't load.
- Reading is how the assistant gets a document's whole text; what it is told of an open document stays a reference.
