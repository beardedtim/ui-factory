# infrastructure

One Adapter per outside system, each doing what a type the server wrote says, in the server's own words. It holds no
decisions of its own and reads no settings: the app's wiring hands it those
([ADR 0011](../../.docs/adr/0011-one-adapter-asks-a-model.md)).

- `openAiChat.ts`: asks a model through the OpenAI chat format (the server's `AskModel`), for Ollama, under its `/v1`,
  and Together, with the settings the wiring gives it.
- `fakeOpenAiChat.ts`: a stand-in for an API that speaks that format, for tests only.
- `fixtureDocuments.ts`: finds documents (the server's `FindDocuments`) in the fixture, matching title and snippet.
- `fixtureManifest.ts`: reads the Manifest (the server's `ReadManifest`) from `manifest.json`, on every call.

A new outside system is a new Adapter here, and choosing it in the app's wiring: no other Layer changes.

- May import: core, shared, and only types from the server (its tests may also run the server's Contract tests).
- Packages: Node built-ins (`node:*`), and the network through `fetch` (its tests: Vitest). No `process.env`
  (`task lint`): only the app's wiring reads settings.
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and `task check:infrastructure`: every Vitest test that uses it, which runs the server's Contract tests (of asking a
  model, finding documents and reading the Manifest) against each Adapter and a stand-in for its outside system, never
  the live Together key.
