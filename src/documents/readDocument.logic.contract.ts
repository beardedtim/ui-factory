import { describe, expect, it } from 'vitest'
import type { Document } from './document.logic'
import type { ReadDocument } from './readDocument.logic'

// The contract of reading a document (readDocument.logic.ts), for every Adapter that reads them, and the Fake, to run
// in its own tests: `readDocumentContract('the fake documents', async (documents) => fakeReadDocument({ documents }))`.
// `holding` gives the implementation, over a stand-in for its outside system that holds these documents.
export function readDocumentContract(implementation: string, holding: (documents: Document[]) => Promise<ReadDocument>) {
  const leavePolicy: Document = {
    id: 'l',
    title: 'Leave Policy',
    type: 'Policy',
    summary: 'How much leave there is, and how to book it.',
    body: { format: 'markdown', text: 'Annual leave is **25 days**.' },
  }
  const onboarding: Document = {
    id: 'o',
    title: 'Onboarding Guide',
    type: 'Guide',
    summary: 'What happens in your first week.',
    body: { format: 'markdown', text: '# Your first week' },
  }

  describe(`${implementation} keeps the contract of reading a document`, () => {
    it('reads the whole document with the id, and not another', async () => {
      const read = await holding([leavePolicy, onboarding])

      expect(await read('o')).toEqual(onboarding)
    })

    it('reads nothing when no document has the id', async () => {
      const read = await holding([leavePolicy, onboarding])

      expect(await read('x')).toBeNull()
    })
  })
}
