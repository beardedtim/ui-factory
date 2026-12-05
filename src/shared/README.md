# shared

Small pure helpers that every Layer uses, such as the server-sent event format both ends of the Assistant API share
(`serverSentEvents.ts`). Only what is pure fits: it imports nothing of ours, no React, no I/O,
and no package unless its rule lists one, so it cannot become a dumping ground. Every Layer may import it.

- May import: nothing of ours.
- Packages: none (its tests: Vitest).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Vitest tests, `task check:shared`. Every Layer depends on it, so a change here runs every Layer's check and
  the end-to-end suite.
