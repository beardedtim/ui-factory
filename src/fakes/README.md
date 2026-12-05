# fakes

One Fake per core interface, for tests and stories only: `fakeAssistantApi` stands in for the Assistant API, with the
switches stories and tests pull (`fails`, `slow`, `streams`, `drops`, `editsFail`, `changesFail`, then `answer()` and
`recover()`).

- May import: core and shared. Only tests and stories may import the fakes.
- Packages: none (its tests: Vitest).
- Checked by: `task boundaries` (its entry in `.dependency-cruiser.cjs`, [ADR 0006](../../.docs/adr/0006-layers.md)),
  and `task check:fakes`: its Vitest tests, where each Fake runs its interface's Contract test from core, and every
  test and story that uses a Fake.
