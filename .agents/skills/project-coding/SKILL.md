---
name: project-coding
description: How we design code - simple, verified, throw-away. Use when designing, refactoring, or implementing code.
---

# Good Code

The most important rule of this codebase is that it can be _changed_, verifiably. Each property below makes that
true, and each builds on the one before it.

## Simple

Code does what it _says_ and nothing else. Write it _declaratively_: it expresses the _business value_ we want,
not the steps to get there. Keep the imperative parts small and at the edges, so the rest reads like a
description of the product.

## Verified

Simple code is easy to verify. Cover it with tests that are themselves simple and declarative (see the testing
skill). When code is hard to test, simplify the code.

## Throw-away

Simple, verified code can be replaced. Any _layer_ can be thrown away and rewritten behind the same interface
without touching any other layer. Code is cheap; the interfaces and the tests that drive them are what we keep.

## Done When

- Every module you touched reads as a statement of what it does.
- Every layer is reached only through its interface, and its tests drive only that interface.
- You could delete any layer you touched, rewrite it, and the existing tests would tell you whether the
  rewrite is correct.
