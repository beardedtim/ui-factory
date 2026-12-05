# 06: Assistant rendering leaves the end-to-end suite

1. Read `before.md` → every assistant e2e test before this change, 86 in 11 spec files.
2. Read `mapping.md` → each of the 32 removed tests names the stories or Vitest tests that now check it; none is
   unmapped. `grep -c "test(" e2e/assistant*.spec.ts` totals 54.
3. Break the Markdown rendering on purpose: in `src/components/ChatMessages.tsx`, render `ReplyText`'s `text` as plain
   text instead of through `<Markdown>`; run `pnpm vitest run --project storybook src/components/ChatMessages.stories.tsx`
   → `FormatsAReply` and the other Markdown stories fail within seconds. Revert.
4. `task e2e` → passes. Recorded run: 91 passed, total 64.5s. The four assistant rendering spec files (markdown, thinking, steps, streaming) are gone from the
   statistics, and `assistant.spec.ts` and `assistant-reopened-timeline.spec.ts` are shorter (its layout tests are now `AssistantPage` stories).
5. `pnpm storybook`, open Components / Chat Messages → the moved states each have a story: Thinking
   (`Thinking Streams Open With A Spinner`), Steps with spinners (`A Step Shows With A Spinner While It Runs`), streaming
   (`Text Streams In`), interrupted (`Marks An Interrupted Reply And Offers Retry`).

Step 5 is recorded by `storybook-shots.mjs` (with `pnpm storybook --port 6106` running): `5-*.png` and
`5-storybook-moved-states.webm`.

## Verified

2026-12-05 on `agentic/fast-e2e` after merging ticket 06:

- Steps 1 and 2: 86 tests before, 32 removed, 54 kept; each removed test names its new home, and the reviewer read
  every story or test behind each row and strengthened the weak ones.
- Step 3: with `remarkGfm` dropped from `ChatMessages.tsx`, the whole `task test` failed in 24.7s on
  `ChatMessages.stories.tsx › Formats A Reply`, which itself took 254ms (`step-3-markdown-broken.txt`); reverted. The
  reviewer also rendered the text plainly instead of through `<Markdown>`, which failed 5 stories.
- Step 4: `task check` passed, e2e 91 of 91 in 63.4s, against 123 in 87.2s after ticket 03. The four rendering spec
  files are gone from the statistics.
- Step 5: each moved state has its story, shown in Storybook: Thinking Streams Open With A Spinner, A Step Shows With A
  Spinner While It Runs, Text Streams In, Marks An Interrupted Reply And Offers Retry.
