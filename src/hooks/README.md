# hooks

Custom React hooks that connect features to React (e.g. through TanStack Query).

- May import: features, shared, and types from core (its tests: the fakes as well).
- Packages: React, TanStack Query (its tests: Vitest and Testing Library as well).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Vitest tests, `task check:hooks`.
