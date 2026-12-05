# features

Pure feature logic, built on core: the Conversation, the Workspace and the Search state. No framework, no network and
no I/O, so plain tests prove it.

- May import: core, shared.
- Packages: none (its tests: Vitest). Only the app may use the framework.
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Vitest tests, `task check:features`.
