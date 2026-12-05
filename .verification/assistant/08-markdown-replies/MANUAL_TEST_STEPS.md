# 08: Markdown replies — manual test steps

Run every command from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium.

1. Run `task dev`, open http://localhost:3000/assistant and ask "show me formatting".
   Expected: a "Formatting sample" heading, **bold** and *italic* text, inline code, a bulleted and a numbered list,
   a code block, a two-column table and a "CommonMark help" link, all formatted, with no `**`, backticks or pipes
   (`1-formatted.png`).
2. Click "CommonMark help".
   Expected: https://commonmark.org/help/ opens in a new tab; the chat stays where it was
   (`1-2-formatting-and-link.webm`).
3. Ask "show me html".
   Expected: `Here is some HTML: <b>bold</b><script>alert(1)</script>` shown as text; nothing is bold, no alert
   (`3-html-as-text.png`, `3-html-is-text.webm`).
4. Create `.assistant-slow` and ask "show me formatting".
   Expected: the reply streams in already formatted; no raw `**`, backticks, `#`, pipes or `](` show at any point
   (`4-formatted-while-streaming.webm`, `4-after-streaming.png`). Delete the flag.
5. Send "**not bold**".
   Expected: your message shows exactly `**not bold**`, asterisks included (`5-not-bold.png`).
6. Run `task e2e` and `task check`.
   Expected: both pass.

## Re-recording

With nothing on port 3100, run `node .verification/assistant/08-markdown-replies/record.mjs`. Step 2 needs internet
access, to load the link's page in the new tab.
Expected: the new tab's address for step 2, the number of streamed states for step 4, one `<step>: as expected`
line per recording, then `Every step as expected, no console errors`, exit 0.

## Verified

2026-12-05 on `agentic/assistant`: `record.mjs` passed every step (17 streamed states in step 4, none with raw
markdown symbols); `task check` passed, with 100 of 100 e2e tests. The recordings of tickets 01-07 were re-run on
the finished branch and pass.
