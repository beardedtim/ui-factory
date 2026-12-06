# 03: The assistant opens a document for you — verification

Recorded 2026-12-05 on `agents/documents`, against `pnpm vite dev` (the same app as `task dev`, scripted assistant),
driven by Playwright. `the-assistant-opens-a-document.webm` records every step below; each step's check passed. Dev
switches are turned on as cookies for the recording, the same as starting with their env vars.

1. Run `task dev`, open the Assistant, ask "search for report" → Search shows the outage report among the results.
2. Ask "show me the outage report" → the Workspace heading reads "Document" and shows the report (title, type,
   formatted text); Search is gone; there is no close or back button.
3. Ask "what is this?" → the reply names the outage report.
4. In a new Conversation, ask "open the outage report" before any search → the reply shows a search Step, then the
   report opens under "Document". Asking "open the zebra handbook" (nothing to find) → nothing opens; the assistant
   says it hasn't found it.
5. With `ASSISTANT_SLOW=1`: show a search, ask "open the outage report", and change the search to "policy" while it
   replies → the search stays "policy", and a notice reads "The assistant wants to open 'Incident Report: Website
   Outage'"; Apply → the document opens.
   **Timing:** the scripted assistant decides within a few hundred ms of the Question, even while slow, so the
   recording holds the Question until the change reaches the Assistant API, as `e2e/assistant-proposes-changes.spec.ts`
   does. A person typing by hand is too slow to see the notice. The same holds for ticket 02's step 6.
6. Leave the Conversation, open another, come back → the document is still open under "Document".
7. With `DOCUMENTS_FAILS=1`, after a search ask "open the outage report" → nothing opens; the assistant says it
   couldn't open it; Search stays.

Also checked: "search for report and open the outage report" → only the search shows, and the assistant says it can
show only one thing at a time.
