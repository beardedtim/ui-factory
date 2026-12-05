# 02: One check says a restyle is safe to ship

**Blocked by:** 01

**Goal:** `task check:look-and-feel` passes only when a change stayed inside the look and broke nothing a product
person cannot edit.

**Done when:**

- A change touching anything outside `src/components`, `src/widgets`, `src/pages` fails, naming the files.
  (`.tickets/` and `.verification/` are free.)
- It runs lint, boundaries, the stories of all three Layers and the whole end-to-end suite, whichever of the three
  changed.
- `check.test.ts` covers: a components-only change runs e2e; a change to `src/hooks` or `e2e/` fails.
- `look-and-feel` runs it before merging a restyle, and hands over to `/nuts-and-bolts` when it cannot go green
  inside the three Layers.

**Decisions:**

- A failing journey is never fixed by editing `e2e/` in this mode: the behaviour changed, so engineering decides.
