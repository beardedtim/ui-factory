import { describe, expect, it } from 'vitest'
import type { Document } from './search.logic'
import type { FindDocuments } from './findDocuments.logic'

// The contract of finding documents (findDocuments.logic.ts), for every Adapter that finds them, and the fake, to run in its
// own tests: `findDocumentsContract('the fake documents', async (documents) => fakeDocuments(documents))`. `holding`
// gives the implementation, over a stand-in for its outside system that holds these documents.
export function findDocumentsContract(implementation: string, holding: (documents: Document[]) => Promise<FindDocuments>) {
  const leavePolicy: Document = { id: 'l', title: 'Leave Policy', type: 'Policy', snippet: 'Annual leave is 25 days.' }
  const onboarding: Document = { id: 'o', title: 'Onboarding Guide', type: 'Guide', snippet: 'Your first week.' }

  describe(`${implementation} keeps the contract of finding documents`, () => {
    it('finds the document the Query names, and not the others', async () => {
      const find = await holding([leavePolicy, onboarding])

      expect(await find('leave')).toEqual([leavePolicy])
    })

    it('finds nothing when no document matches the Query', async () => {
      const find = await holding([leavePolicy, onboarding])

      expect(await find('pension')).toEqual([])
    })
  })
}
