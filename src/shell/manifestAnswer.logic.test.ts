import { describe, expect, it } from 'vitest'
import { manifestAnswer } from './manifestAnswer.logic'

// A Manifest that lists these feature ids.
const listing = (features: string[]) => async () => features

describe('manifestAnswer', () => {
  it('lists the features the Manifest lists', async () => {
    await expect(manifestAnswer(listing(['search', 'assistant']))).resolves.toEqual(['search', 'assistant'])
  })

  it('lists no features when the Manifest lists none', async () => {
    await expect(manifestAnswer(listing([]))).resolves.toEqual([])
  })

  it('ignores features the app does not know, spaces around them, and repeats', async () => {
    await expect(manifestAnswer(listing(['search', ' foo', 'search ', ' assistant']))).resolves.toEqual(['search', 'assistant'])
  })

  it('fails when the Manifest cannot be read', async () => {
    const unreadable = async () => {
      throw new Error('no Manifest')
    }
    await expect(manifestAnswer(unreadable)).rejects.toThrow('no Manifest')
  })
})
