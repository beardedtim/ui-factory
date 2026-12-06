# Atlas: the dark restyle

The whole app restyled from a plain white demo to **Atlas**, a dark app with one violet-to-cyan accent. Everything
works as before; only the look and the layout changed. The app now fits the window like a desktop app: the page never
scrolls, and only the parts that need it (results, a document, the chat, History, the Workspace) scroll inside.

Start the app with `task dev`, open http://localhost:3000, and keep the window about 1024 × 640 or larger.
`record.mjs` in this folder plays each step and saves what it saw: `<step>.webm` (video) and `<step>.png` (still).

1. **Home.** Open http://localhost:3000.
   Expected: a dark page with a faint violet glow at the top. The top bar shows the Atlas diamond and the name
   "Atlas", then Search and Assistant as pills with icons. Below: "What do you want to know?", the last words in the
   violet-to-cyan accent, and two large tiles, Search and Assistant, each with an icon, a line on what it is for, and
   "Open →". Hovering a tile lifts it and edges it in violet. The browser tab says "Atlas". Nothing scrolls.
   (`1-home`)
2. **Search.** Click Search in the top bar, and type `report`.
   Expected: a large search box with a magnifier that glows violet while you type in it; "5 documents" under it; each
   result a dark row with its title, an outlined type tag (REPORT, GUIDE…) and its snippet. (`2-search`)
3. **Read a document.** Click "Incident Report: Website Outage".
   Expected: the results move to a column on the left, and the document opens in a reading pane on the right, with
   its type tag, a large title, and its text. The opened result is tinted violet, with an accent bar down its left
   edge. Scrolling the document scrolls only its pane: the search box and results stay put. The × at the top right
   closes it. (`2-search`)
4. **Search's quiet states.** Clear the box.
   Expected: "Search the documents" in a dashed outline where results would be. Type `zzzz`: "No results for
   "zzzz"" in the same outline. (`3-search-states`)
5. **Assistant.** Click Assistant in the top bar.
   Expected: History on the left, darker, with "+ New conversation". In the middle, the Atlas diamond glowing above
   "How can I help?", and at the bottom a floating message box, "Ask Atlas anything…", with a round arrow button that
   lights up in the accent once you type. A "Workspace" pill sits at the top right of the chat. (`4-assistant`)
6. **Ask.** Type `search for policy` and press Enter.
   Expected: your message on the right in a violet bubble; the reply on the left beside the Atlas diamond, on the
   page itself, not in a bubble. While Atlas waits, three violet dots pulse beside "Assistant is thinking…". The
   Workspace opens on the right, darker, with a small violet "WORKSPACE" label over "Search" and the same results as on
   the Search page. History lists "search for policy", marked current by an accent bar. (`4-assistant`)
7. **A document in the Workspace.** Click "Annual Leave Policy" in the Workspace.
   Expected: the document opens in the Workspace, styled as on the Search page, with "← Back to results".
   (`4-assistant`)
8. **Not found.** Open http://localhost:3000/no-such-page.
   Expected: a large "404" in the accent, "Page not found", "There's nothing at this address.", and a round accent
   "Go home" button that opens the home page. (`5-not-found`)
