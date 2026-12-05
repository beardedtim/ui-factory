# 03: Dev switches from config, not files — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. `record.mjs` drives steps 1–3 in
the browser against `vite dev`, as `task dev` starts it, each with its env var, and saves the videos (`.webm`) and
screenshots (`.png`) named below: `node .verification/fast-e2e/03-dev-switches-from-config/record.mjs`.

1. `SEARCH_SLOW=1 task dev`, type "policy" on `/search`.
   Expected: "Searching…" for about 2 seconds, then the results. (`1-search-slow`, `1a-searching`, `1b-results`)
2. Start `task dev` with each other switch's env var and try its state:
   - `SEARCH_FAILS=1`, search "policy" → "Search failed, try again" with Retry. (`2a-search-fails`)
   - `ASSISTANT_FAILS=1`, ask "hello" at `/assistant` → "Something went wrong, try again" with Retry.
     (`2b-assistant-fails`)
   - `ASSISTANT_SLOW=1`, ask "research policy" → the Reply streams in slowly, with Stop showing, then completes.
     (`2c-assistant-slow`, `2c-streaming-with-step`, `2c-complete`)
   - `ASSISTANT_DROPS=1`, ask "hello" → "Response interrupted". (`2d-assistant-drops`)
3. `task dev` with no switch: search "policy", then ask "hello".
   Expected: results at once and the scripted Reply, nothing fails or slows (`3-no-switch`); `ls config` → no such
   folder; `git grep DEV_SWITCHES_FILE` finds it only in ADR 0009's history.
4. `task e2e`.
   Expected: every test passes, one worker at a time; the statistics show the switched specs much faster than the
   baseline in `../01-suite-statistics/`.
5. Read **Dev switch** in `.docs/GLOSSARY.md`.
   Expected: env vars when starting the app, and a test's own switches as a cookie its browser sends; no file.

## Verified

2026-12-05 on `agentic/fast-e2e` after merging ticket 03 (resolved with ticket 04):

- Step 1: "Searching…" showed, then the results arrived 2.6s after typing, including the wait after typing.
- Steps 2 and 3: every state as expected; with no switch the results came in 0.8s.
- Step 4: `task check` passed, with e2e 123 of 123 in 87.2s (baseline 174.3s). The switched specs fell sharply:

  | Spec file                   | Now   | Baseline |
  | --------------------------- | ----- | -------- |
  | assistant-thinking.spec.ts  | 5.4s  | 18.7s    |
  | assistant-steps.spec.ts     | 6.0s  | 19.2s    |
  | assistant-markdown.spec.ts  | 3.0s  | 10.4s    |
  | searching-indicator.spec.ts | 12.9s | 20.9s    |

  The slowest single test took 2.6s, against 8.7s in the baseline.
- Step 5: as expected.
