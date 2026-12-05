# e2e

The end-to-end suite: Playwright specs that drive the app in a real browser, as a user meets it, against their own
servers of the E2e build. An owned area, not a Layer.

Each run builds the app afresh (`vite build --mode e2e`) into a folder of its own under `node_modules/.e2e-builds/`,
removed when the run ends, and starts every server from that build (`vite preview`), each told its Manifest when it
starts (`servers.ts`). Each run picks free ports for its servers, and a spec that runs another assistant gets free
ports for it and its server too, so worktrees run the suite side by side with nothing to set up
([ADR 0008](../.docs/adr/0008-e2e-suite-on-a-fresh-e2e-build.md)).

Each run ends with its statistics (`statistics.ts`, a reporter after `list`): its total time, the time before the
first spec, each spec file's time slowest first, and the 10 slowest tests. `task e2e -- e2e/<spec>.spec.ts` runs one
spec file. Nothing is enforced: a run passes or fails only on its tests.

A run runs up to 4 tests at once, fewer on a machine with fewer cores, all against the same servers; the list says how
many workers it uses. So each test acts on and checks only the Conversations it made, found by their addresses or its
own Questions and titles, never by being first or newest in History, and the app keeps no test-only reset.

Each test turns on the Dev switches it needs for itself only, `await setDevSwitch(page, 'search.fails', true)`
(`devSwitches.ts`): a cookie of its own browser context, so no other test sees it. The servers have `.env.e2e`'s
settings, such as the slow switches' short paces, from the build.

- May import: nothing from the app (`src/`). It keeps its own copy of what it needs, such as the Dev switches' names.
- Checked by: `task boundaries` (its rule in `.dependency-cruiser.cjs`, [ADR 0006](../.docs/adr/0006-layers.md)), and
  `task e2e`, which `task check` runs when `e2e/`, app, pages, core, shared or the Guard files change.
