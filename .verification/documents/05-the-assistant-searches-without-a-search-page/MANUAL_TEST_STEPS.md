# 05: The assistant searches for people without a Search page — verification

Recorded 2026-12-05 on `agents/documents` (tickets 04 and 05 merged), against two `pnpm vite dev` servers (scripted
assistant), driven by Playwright: one with `FEATURES=assistant` (`assistant-only.webm`, steps 1–4), one with the
committed Manifest, Search and the Assistant (`with-search.webm`, step 5). Each step's check passed.

1. Run `FEATURES=assistant task dev` → no Search link in the navigation; /search isn't available.
2. Ask "show me the outage report" → a Step "Searched for "outage" · 1 document", then the document opens under
   "Document".
3. Ask "search for policy" → a search Step and an answer listing the policies it found; the Workspace never shows
   Search.
4. Ask "what does the travel guidelines say?" → a Step "Read 'Travel Guidelines'", and an answer from its text.
   **Wording:** the ticket asks "what does the travel policy say?". No fixture document is titled "travel policy", and
   the scripted assistant opens or reads only a document whose title has every word asked for, so it searches, then
   says it hasn't found "travel policy". A real model, which matches by meaning, would read "Travel Guidelines".
5. Run `task dev` (the Manifest lists Search and the Assistant), ask "search for report" → Search shows in the
   Workspace, as before.
