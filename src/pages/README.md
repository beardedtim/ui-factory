# pages

One page per route, arranging widgets.

Pages know no Addresses: a page that links somewhere takes the Address as a prop from the app. `task lint` fails on any string starting with `/` here, outside stories.

- May import: widgets, shared, and types from core.
- Packages: React, Chakra (its stories: Storybook as well).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and its Storybook stories. A story gives its page data through the widgets' Storybook
  decorators (`src/widgets/with*.tsx`) and the fakes, and its Addresses through the one decorator
  (`.storybook/withOutside.tsx`).
