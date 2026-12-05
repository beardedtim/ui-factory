import { describe, expect, it } from 'vitest'
import type { ReadManifest } from './readManifest.logic'

// The contract of reading the Manifest (readManifest.logic.ts), for every Adapter that reads it, to run in its own tests:
// `readManifestContract('the fixture Manifest', async (features) => fixtureManifest(await fileListing(features)))`.
// `listing` gives the implementation, over a stand-in for its outside system that lists these feature ids.
export function readManifestContract(implementation: string, listing: (features: string[]) => Promise<ReadManifest>) {
  describe(`${implementation} keeps the contract of reading the Manifest`, () => {
    it('reads the feature ids the outside system lists, in order', async () => {
      const read = await listing(['assistant', 'search'])

      expect(await read()).toEqual(['assistant', 'search'])
    })

    it('reads no features when the outside system lists none', async () => {
      const read = await listing([])

      expect(await read()).toEqual([])
    })
  })
}
