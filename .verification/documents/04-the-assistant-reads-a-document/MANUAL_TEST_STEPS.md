# 04: The assistant reads a document to answer — verification

Recorded 2026-12-05 on `agents/documents` (tickets 04 and 05 merged), against `pnpm vite dev` (the same app as
`task dev`, scripted assistant), driven by Playwright. `the-assistant-reads-a-document.webm` records the steps below;
each step's check passed. `documents.fails` is turned on as a cookie, the same as `DOCUMENTS_FAILS=1`.

1. Run `task dev`, ask "search for report", then "what does the outage report say?" → a Step "Reading 'Incident
   Report: Website Outage'" turns into "Read '…'"; the answer quotes the report's text ("…09:10 to 11:12. No customer
   data was lost."), which is not in the search snippet; the Workspace still shows Search.
2. Ask "open the outage report", then "what does it say about the status page?" → a Reading Step, then an answer
   quoting the line about the status page.
3. With `DOCUMENTS_FAILS=1`, after a search ask "what does the outage report say?" → the Step reads "Couldn't read
   'Incident Report: Website Outage'"; the assistant says it couldn't read it.
