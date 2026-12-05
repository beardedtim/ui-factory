# The end-to-end suite runs on a fresh E2e build, on free ports

Each `task e2e` run builds the app afresh (`vite build --mode e2e`, so with `.env.e2e`,
[ADR 0007](./0007-env-file-per-build-mode.md)) and starts every server it needs from that build with `vite preview`,
each told its Manifest when it starts. It never reuses an earlier build, and it no longer runs `vite dev`: losing
end-to-end coverage of the dev server is accepted.

Each run picks free ports for its servers, and a spec that runs another assistant picks free ports for it and the
server pointing at it. There is no ports file and no fixed base, so worktrees run the suite side by side with nothing
to set up.

## How

- Playwright's main process chooses the ports and the build folder when it loads `e2e/servers.ts`, and puts them in
  `E2E_PORTS` and `E2E_BUILD`; its workers inherit them rather than choosing again.
- The first web server's command makes the build before it starts. Playwright starts its web servers one after the
  other, in order, and before `globalSetup`, so the build cannot go in `globalSetup`.
- The build goes in its own folder under `node_modules/.e2e-builds/`, removed when the run ends: the built server
  imports its packages, which it finds only from a folder under the project.

## Considered Options

- **Building in `task e2e`, before Playwright**: dropped, as `pnpm e2e <spec>`, which the testing skill uses, would then
  run against no build or a stale one.
- **Reusing the last build when the source has not changed**: dropped, as the build takes seconds and a stale build
  would test something other than the change.
- **A base port in a gitignored `e2e/.ports`** (layer-ownership ticket 12): dropped, as each worktree had to choose a
  free base by hand, and the other assistant's fixed port kept two of its specs from running at once.
