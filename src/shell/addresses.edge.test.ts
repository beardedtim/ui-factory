import { describe, expect, it } from 'vitest'
import { addresses } from './addresses.edge'
import { getRouter } from './router.edge'

const router = getRouter()

// The route the router opens at this address, or the root alone when nothing is there (not found).
const routeAt = (address: string) => router.matchRoutes(address, {}).at(-1)?.routeId

describe('every Address the app hands out opens a page', () => {
  it('home is the home page', () => {
    expect(routeAt(addresses.home)).toBe('/')
  })

  it('Search is the Search page', () => {
    expect(routeAt(addresses.features.search)).toBe('/search')
  })

  it('Assistant is the Assistant page', () => {
    expect(routeAt(addresses.features.assistant)).toBe('/assistant/{-$id}')
  })

  it('a Conversation is the Assistant page', () => {
    expect(routeAt(addresses.conversation('c1'))).toBe('/assistant/{-$id}')
  })

  it('an address no route answers is not found', () => {
    expect(routeAt('/find')).toBe('__root__')
  })
})
