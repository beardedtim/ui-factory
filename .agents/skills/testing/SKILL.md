---
name: testing
description: How we test - red first, then the minimum code to go green, and under /look-and-feel, verification the user can follow. Use when writing, fixing, or reviewing tests, building test-first, or recording verification.
---

# Testing

We test to gain _confidence_ that the software delivers its _user value_. A test earns its place only if it
would fail when that value is missing.

## The Loop

Work in vertical slices: one behaviour, one test, the minimum code, repeat. Each test is a _tracer bullet_:
let what it teaches you aim the next one.

1. **Red.** Write one test for the next behaviour, named after it. When a ticket's User Stories describe it, take
   the scenario's `Given`, `When`, and `Then` as the test's arrange, act, and assert. Run it and watch it fail.
   Done when: it fails _because the behaviour is missing_, and the failure message says so. A failure from a
   typo, import, or setup error is not red yet.
2. **Green.** Write the least code that makes it pass.
   Done when: this test, and the tests of what you changed, pass. That means the spec or test file you're working in, plus the Vitest tests that import the changed files.
3. **Repeat** until every behaviour of the change has a green test.

Refactoring sits outside the loop. It belongs to review, with the tests as its safety net.

Run tests through the taskfile:

- pnpm e2e e2e/<spec>.spec.ts for one e2e spec
- pnpm vitest run <file> for one Vitest file
- pnpm vitest related <changed files> for the tests that import what you changed

## Good Tests

Test the _interface_, not the _implementation_. Drive the code the way a user or caller does, and assert on
what they observe: text on screen, a returned value, an emitted event.

```ts
// Implementation-coupled: breaks on refactor, passes even if nothing renders
vi.mock('@api/')
it('calls the API', () => {
  render(<UserPage />)
  expect(api.getUser).toHaveBeenCalled()
})

// User value: survives refactor, fails only when the user can't see their name
it('shows the user name', async () => {
  const api = fakeApi({ user: { name: 'Ada' } })
  render(<UserPage api={api} />)
  expect(await screen.findByText('Ada')).toBeVisible()
})
```

- **Fakes go at seams.** Pass a fake through the code's public interface (props, constructor, parameter).
  If the only way to test is to mock one of our own modules, the code is missing a seam: fix the design
  (see the project-coding skill), then test.
- **Expected values come from outside the code**: a literal, a worked example, the ticket. An assertion that
  recomputes the answer the way the code does passes by construction.
- **Names are specifications** of user value: `shows the user name`, read alongside the `describe`, should
  tell a reader what the software does.
- **Tests are declarative**: arrange, act, assert, with no branches or loops inside a test.

## Verification

Tests prove each slice; verification proves the change to someone who doesn't read code. Record it only under
`/look-and-feel`; under `/nuts-and-bolts` the diff is the record.

Store it in `.verification/<epic>/<issue>/` for a ticket, or `.verification/restyles/<YYYY-MM-DD>-<slug>/` for a
restyle with no ticket. Verification under `.verification/.archive/` is history: never re-verify or edit it.

- `MANUAL_TEST_STEPS.md`: numbered steps a human or agent follows to see the user value, each with its
  expected result.
- A Playwright recording of every change visible in the browser.

Done when: a reviewer who has never seen the code can follow the steps, without asking you anything, and see
every expected result.
