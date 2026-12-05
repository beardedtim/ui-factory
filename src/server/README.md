# server

What is left of the server Layer until the shell moves (feature-roles ticket 03): the Manifest answer
(`manifestAnswer`), what it asks of the outside in its own words (`readManifest.ts`, with its Contract test beside it),
and the Dev switches, which the app's wiring hands to whoever heeds them. The app's own Assistant API, its Engines and
asking a model are the Assistant's (`src/assistant/`), and the search answer is Search's (`src/search/`, ADR 0012).

- May import: core, shared.
- Packages: none, and no Node built-in (its tests: Vitest). It reaches nothing outside: no network and no
  settings, its tests included (`task lint`). The app's wiring hands it everything, the Dev switches included.
  Only the app may use the framework.
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and every Vitest test that uses it.
