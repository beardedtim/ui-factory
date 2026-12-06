# 02: Read a document inside the Workspace's Search — verification

Recorded 2026-12-05 on `agents/documents`, against `pnpm vite dev` (the same app as `task dev`, scripted assistant),
driven by Playwright. `read-a-document-in-the-workspace.webm` records steps 1–8 below; each step's check passed. The
Dev switches are turned on as cookies for the recording, which is the same as starting with their env vars.

1. Run `task dev`, open the Assistant, ask "search for report" → Search opens in the Workspace with results.
2. Click "Incident Report: Website Outage" → the document (title, type, formatted text) replaces the results, with
   "Back to results".
3. Ask "what is this about?" → the reply names the outage report and its summary.
4. Click "Back to results" → the results for "report" show again, the box still reads "report".
5. Open the document again, then ask "search for policy" → the Workspace shows the policy results; the document is
   closed.
6. With `ASSISTANT_SLOW=1 task dev`, ask "search for report", and while it replies open "Annual Leave Policy" → the
   document stays, and a notice offers the assistant's search for "report"; Dismiss → the document is still open.
7. Leave the Conversation with the document open, start a new one and ask something, go back to the first → the
   document is still open, with "Back to results".
8. With `DOCUMENTS_FAILS=1 task dev`, click a result in the Workspace → "This document couldn't be loaded" with
   "Try again"; with the switch off again, "Try again" shows the document.

Applying the notice in step 6 (the assistant's search shows, no document open) is covered by the story
`AssistantPageWorkspace › Applying The Search While Reading`, not the recording.
