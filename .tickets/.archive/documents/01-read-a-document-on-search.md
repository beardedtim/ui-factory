# 01: Read a document on Search

**User value:** a person searching on /search can click a result and read the whole document beside the results,
and share or reload the link with that document still open.

**Blocked by:** None

**Prototype:** None

## User Stories

**As a** person searching the organisation's documents, **I want** to read a document I found without leaving the
results, **so that** I can tell whether it is the one I need and move on to the next.

Scenario: Opening a result
Given I searched for "report" on /search
When I click "Incident Report: Website Outage"
Then a panel beside the results shows the document's title, its type and its whole text, formatted
And that result is highlighted in the list

Scenario: The document is loading
Given documents take a while to load
When I click a result
Then the panel shows that the document is loading until it arrives

Scenario: Switching documents
Given a document is open in the panel
When I click another result
Then the panel shows that document instead
And the highlight moves to that result

Scenario: Closing the panel
Given a document is open in the panel
When I click the panel's close button
Then the panel closes, no result is highlighted, and the link no longer names the document

Scenario: Sharing or reloading
Given I searched for "report" and opened "Incident Report: Website Outage"
When I reload the page, or open its link in another tab
Then the same search shows, with the same document open in the panel and its result highlighted

Scenario: A document that doesn't exist
Given a /search link that names a document that doesn't exist
When I open it
Then the panel says "This document doesn't exist"
And I can close it

Scenario: The document can't be loaded
Given loading documents fails (`documents.fails` is on)
When I click a result
Then the panel says the document couldn't be loaded, with "Try again"
And once loading works again, "Try again" shows the document

Scenario: Formatting
Given a document whose text has headings, paragraphs, lists, bold, italics and a link to a web page
When it is open in the panel
Then each shows formatted, read-only, and the link opens in a new tab

## Manual Test Steps

1. Run `task dev`, open /search, search "report" → results show; no panel.
2. Click "Incident Report: Website Outage" → the panel shows its title, type and formatted text; the result is
   highlighted; the address bar now names the document.
3. Click another result → the panel and the highlight switch to it.
4. Reload → the same search and the same document show, without clicking anything.
5. Click the panel's close button → the panel closes, no highlight, the address bar no longer names a document.
6. Edit the address bar to name a document id that doesn't exist → the panel says "This document doesn't exist".
7. Throttle the network in the browser's dev tools, click a result → the panel shows it is loading, then the
   document.
8. Restart with `DOCUMENTS_FAILS=1 task dev`, click a result → "couldn't be loaded" with "Try again"; Search's
   results themselves still show.
9. Try to type into the document's text → nothing changes; it is read-only.

## Decisions

- Documents is a core feature, always on whatever the Manifest says; Search finds documents, Documents shows them.
- Each document has an id, a title, a type, a short summary and a body. All of it is fake data, a stub for a future
  documents API.
- The summary isn't shown on /search in this ticket; the assistant uses it from ticket 02 on. It is written with the
  data: no model writes it.
- The body is markdown today; the document's format must be easy to change, as PDF comes later. Only markdown is
  shown in this epic.
- The body is shown read-only with TipTap, wrapped in Chakra's rich text editor.
- Formatting covered: headings, paragraphs, lists, bold, italics, links to web pages (opening in a new tab). No links
  between documents, no images, no tables.
- There is no standalone Document page: a document is read in the /search panel, and in the Workspace (tickets 02, 03).
- The panel's open document is page state; the link mirrors it by the document's id and restores it on reload. The
  link is not what drives the state.
- `documents.fails` is a new Dev switch, mirroring `search.fails`: loading a document fails everywhere while it is on.
- The `#3` refactor from the architecture review (a typed Widget declaration, assembled once) is not a ticket:
  engineering does it while building tickets 02 and 03, shaped by what they need. No Widget registry.
