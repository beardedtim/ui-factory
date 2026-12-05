# components

Pure presentation built with Chakra UI: props in, markup out.

- May import: shared, types from core, and a feature folder's logic and views (the shell's `InAppLink`).
- Packages: React, Chakra, and react-markdown with remark-gfm and remend to format a Reply's markdown
  (its stories: Storybook as well).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Storybook stories.
