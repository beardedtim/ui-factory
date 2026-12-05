import { describe, expect, it } from 'vitest'
import { requireFeature } from './requireFeature.edge'

describe('requireFeature', () => {
  it('sends the user home from a switched-off feature', () => {
    expect(() => requireFeature('assistant')({ context: { manifest: ['search'] } })).toThrow(
      expect.objectContaining({ options: expect.objectContaining({ to: '/' }) }),
    )
  })

  it('lets the user open an available feature', () => {
    expect(() => requireFeature('search')({ context: { manifest: ['search'] } })).not.toThrow()
  })
})
