# e2e

The end-to-end suite: Playwright specs that drive the app in a real browser, as a user meets it, against their own
`vite dev` servers. An owned area, not a Layer.

Its servers use five ports from the base port in `e2e/.ports` (3200 if there is none). Whoever runs the suite in a
worktree writes that gitignored file, choosing a free base, so worktrees can run the suite side by side.

- May import: nothing from the app (`src/`). It keeps its own copy of what it needs, such as the Dev switches' names.
- Checked by: `task boundaries` (its rule in `.dependency-cruiser.cjs`, [ADR 0006](../.docs/adr/0006-layers.md)), and
  `task e2e`, which `task check` runs when `e2e/`, app, pages, core, shared or the Guard files change.
