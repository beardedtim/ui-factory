# 07: Search rendering leaves the end-to-end suite — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. Nothing changes in the app, so
there is no recording; `step-3-indicator-broken.txt` holds the output as verified.

1. Read `before.md`.
   Expected: every test in the search, Search session, searching indicator, Manifest and not-found specs before this
   change, 35 in five spec files.
2. Read `mapping.md`.
   Expected: each removed test names the story, hook test or kept journey that now checks the same behaviour, and the
   file ends "None unmapped".
3. Break the searching indicator on purpose: in `src/components/SearchView.tsx`, make the `role="status"` text always
   empty, then run `task test`; revert with `git checkout src/components/SearchView.tsx`.
   Expected: it fails within seconds, on `DocumentSearch.stories.tsx`'s searching stories.
4. `task e2e`.
   Expected: it passes, with fewer tests and a lower total than before this ticket; `searching-indicator.spec.ts` and
   `search-session.spec.ts` are gone from the statistics.

## Verified

2026-12-05 on `agentic/fast-e2e` after merging ticket 07 (after 06):

- Steps 1 and 2: 35 tests before, 13 after (search 3, manifest 6, not-found 4). The reviewer read every story or test
  behind each row. It turned the failure journey into opening a shared failing link, so the route loader's failure
  path is still checked end to end. It also saw the new preloaded-results hook test go red when the behaviour broke.
- Step 3: 4 stories failed (Says It Is Searching In Place Of Earlier Results / Of The Prompt / Of No Results, and
  Shows The Prompt When The Box Is Cleared While Searching), about 1.1s each; the whole `task test` took 21.5s.
- Step 4: `task check` passed, e2e 69 of 69 in 45.6s, against 91 in 63.4s after ticket 06; the two spec files are gone
  from the statistics.
