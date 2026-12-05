# 08: Features become pure, and clients get their own Layer — manual test steps

Run from the repo root after `pnpm install`. Needs go-task and Playwright's Chromium. `steps-1-3-output.txt` holds the
output of steps 1–3 as verified.

1. `task boundaries`, and read the `features` and `clients` entries in `.dependency-cruiser.cjs`.
   Expected: passes; each imports only core and shared, with `packages: []`. (Until ticket 09, features' `*.server.ts`
   files may still use Node built-ins and `yaml`, through a `serverPackages` exception marked for 09.)
2. Add `import { createServerFn } from '@tanstack/react-start'` (and use it) to `src/features/searchState.ts`, run
   `task boundaries`.
   Expected: fails with "only the app may use the framework: src/features/searchState.ts → @tanstack/react-start".
   Revert.
3. `task check:features` and `task check:clients`
   Expected: both pass, without starting a server.
4. `task dev`: search /search for "policy"; on /assistant ask "search for report", then type "policy" in the
   Workspace's Search; ask "search for policy", start a New conversation, ask "hello"; rename "search for policy" to
   "Policy review" and delete "hello".
   Expected: all as before: results (`4a-search-results.png`); the Workspace opens Search on "report", then shows the
   policy documents (`4b-workspace-opens-report.png`, `4c-new-query-in-workspace.png`); History shows "Policy review"
   and no "hello", also after a reload (`4d-renamed.png`, `4e-deleted-after-reload.png`). Videos: `4a-search.webm`,
   `4b-ask-and-workspace.webm`, `4d-rename-and-delete.webm`.
5. `task check` and `task e2e`
   Expected: both pass.

## Re-recording step 4

With nothing on port 3130, run `node .verification/layer-ownership/08-pure-features-and-clients/record.mjs`.
Expected: three `<step>: as expected` lines, then `Every step as expected, no page or console errors`, exit 0.

## Verified

2026-12-05 on `agentic/layer-ownership`, after merging: steps 1–3 as expected (features 192 tests plus the contract
run, clients 45, no server); `record.mjs` passed step 4 with no page or console errors; `task check` passed, with every
Layer check, shared's first 8 tests, and the end-to-end suite, 121 of 121.
