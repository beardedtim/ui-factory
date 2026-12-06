import { describe, expect, it } from 'vitest'
import type { Document } from './document.logic'
import { documentAnswer } from './documentAnswer.logic'
import { fakeReadDocument } from './fakeReadDocument.logic'

const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '# What happened' },
}
const read = fakeReadDocument({ documents: [outage] })

describe('documentAnswer', () => {
  it('answers with the document with the id', async () => {
    expect(await documentAnswer('9', { read, switches: { 'documents.fails': false } })).toEqual(outage)
  })

  it('answers with no document when none has the id', async () => {
    expect(await documentAnswer('99', { read, switches: { 'documents.fails': false } })).toBeNull()
  })

  it('fails while documents.fails is on', async () => {
    await expect(documentAnswer('9', { read, switches: { 'documents.fails': true } })).rejects.toThrow(
      "Couldn't read the document",
    )
  })
})
