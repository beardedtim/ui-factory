import { createMemoryHistory } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { getRouter } from './router.edge'

describe("the app's links", () => {
  it('hold each search param as plain text, also one that looks like a number', () => {
    const router = getRouter()

    expect(router.buildLocation({ to: '/search', search: { q: '2025', document: '9' } }).href).toBe(
      '/search?q=2025&document=9',
    )
  })

  it('read each search param as the text it holds', () => {
    const router = getRouter()
    const link = createMemoryHistory({ initialEntries: ['/search?q=2025&document=9'] }).location

    expect(router.parseLocation(link).search).toEqual({ q: '2025', document: '9' })
  })
})
