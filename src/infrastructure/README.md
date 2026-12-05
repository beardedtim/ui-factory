# infrastructure

What is left of the infrastructure Layer until the shell moves (feature-roles ticket 03): one Adapter, doing what a type
the server wrote says, in the server's own words. It holds no decisions of its own and reads no settings: the app's
wiring hands it those. The Adapter that asks a model is the Assistant's (`src/assistant/openAiChat.edge.ts`,
[ADR 0011](../../.docs/adr/0011-one-adapter-asks-a-model.md)).

- `fixtureManifest.ts`: reads the Manifest (the server's `ReadManifest`) from `manifest.json`, on every call.

- May import: core, shared, and only types from the server (its tests may also run the server's Contract tests).
- Packages: Node built-ins (`node:*`), and the network through `fetch` (its tests: Vitest). No `process.env`
  (`task lint`): only the app's wiring reads settings.
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Vitest test, which runs the server's Contract test of reading the Manifest against the Adapter.
