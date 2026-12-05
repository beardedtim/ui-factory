# core

Pure domain logic and types, and the interfaces between Layers: no React, no I/O. Beside each interface, its Contract
test (`<interface>.contract.ts`), which every implementation and its Fake run; only tests may import it.

- May import: shared.
- Packages: none (its tests: Vitest).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Vitest tests, and every test that runs its Contract tests, `task check:core`. Every Layer depends on it, so a
  change here runs every Layer's check and the end-to-end suite.
