import { describe, expect, it } from 'vitest'
import { assistantApiUrl } from './assistantApiUrl.edge'

describe('assistantApiUrl', () => {
  it("is this app's own Assistant API when the setting is left at its default", () => {
    expect(assistantApiUrl({})).toBe('/api/assistant')
  })

  it('is the server the setting points at', () => {
    expect(assistantApiUrl({ ASSISTANT_API_URL: 'http://localhost:4000/assistant' })).toBe(
      'http://localhost:4000/assistant',
    )
  })
})
