# 01: Read a document on Search — verification

Recorded 2026-12-05 on `agents/documents`, against `pnpm vite dev` (the same app as `task dev`), driven by Playwright.
`read-a-document-on-search.webm` is the recording of steps 1–6, 8 and 9 below; each step's check passed.

1. Run `task dev`, open /search, type "report" → results show; no document panel.
2. Click "Incident Report: Website Outage" → the panel beside the results shows its title, its type and its formatted
   text (headings, a bulleted list, bold, italics, a link); that result is highlighted; the address bar reads
   `/search?q=report&document=9`; the link in the text opens in a new tab.
3. Click "Annual Report 2025" → the panel and the highlight switch to it.
4. Reload → the same search and the same document show, without clicking anything.
5. Click the panel's close button ("Close the document") → the panel closes, no result is highlighted, the address bar
   reads `/search?q=report`.
6. Open `/search?q=report&document=999` → the panel says "This document doesn't exist", with its close button.
7. Throttle the network in dev tools and click a result → the panel says "Loading the document…" until it arrives.
   Not in the recording (dev tools throttling); covered by the stories `SearchPage › Says The Document Is Loading` and
   `DocumentView › Loading`.
8. Restart with `DOCUMENTS_FAILS=1 task dev` (the recording turns the switch on as its cookie instead), click a result
   → "This document couldn't be loaded" with "Try again"; Search's results still show. Turn the switch off, click
   "Try again" → the document shows.
9. Try to type into the document's text → nothing changes; it is read-only.

Known limit: without JavaScript, a shared link shows the document's title and type, not its text, which appears once
the page runs in the browser.
