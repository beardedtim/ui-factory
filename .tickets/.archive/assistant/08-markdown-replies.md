# 08: Markdown replies

**User value:** a user can read well-formatted replies, with headings, lists, code and tables, even while they
stream.

**Blocked by:** 07-streaming-replies

## User Stories

**As a** user, **I want** the assistant's replies formatted, **so that** longer answers are easy to read.

Scenario: Formatted reply
Given the user asks "show me formatting"
When the reply arrives
Then they see a heading, bold and italic text, a bulleted and a numbered list, inline code, a code block, a table
and a link, all formatted

Scenario: Links
Given a reply contains a link
When the user clicks it
Then it opens in a new tab

Scenario: Raw HTML is not run
Given a reply contains `<b>bold</b><script>alert(1)</script>`
When it shows
Then the tags show as plain text and nothing runs

Scenario: Formatting while streaming
Given replies stream slowly
When the user asks "show me formatting"
Then the reply is formatted as it appears, without raw markdown symbols flashing up for finished parts

Scenario: The user's own messages
Given the user sends "**not bold**"
When it shows
Then it shows exactly as typed, not formatted

## Manual Test Steps

1. Run `task dev`, open `/assistant`, ask "show me formatting" → heading, bold, italic, both lists, inline code, a
   code block, a table and a link, all formatted.
2. Click the link → it opens in a new tab.
3. Ask "show me html" → the HTML tags show as text; no alert, nothing runs.
4. Create `.assistant-slow` and ask "show me formatting" → it is formatted as it streams. Delete the flag.
5. Send "**not bold**" → shows with the asterisks.
6. Run `task e2e` and `task check` → both pass.

## Decisions

- Assistant messages render GitHub-flavoured markdown: headings, bold and italic, lists, links, inline and block
  code, tables.
- Links open in a new tab; raw HTML is shown as text and never rendered.
- User messages stay plain text.
- Mock script: "show me formatting" replies with a sample of every supported element; "show me html" replies with
  raw HTML including a script tag.
