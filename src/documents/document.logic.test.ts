import { describe, expect, it } from 'vitest'
import { documentState, openDocumentId, type Document } from './document.logic'

const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '# What happened' },
}

describe('documentState', () => {
  it('is closed while no document is open', () => {
    expect(documentState(undefined, { failed: false })).toEqual({ kind: 'closed' })
  })

  it('is loading until the open document arrives', () => {
    expect(documentState('9', { failed: false })).toEqual({ kind: 'loading', id: '9' })
  })

  it('shows the open document once it arrives', () => {
    expect(documentState('9', { result: outage, failed: false })).toEqual({ kind: 'shown', id: '9', document: outage })
  })

  it("says the open document doesn't exist when no document has its id", () => {
    expect(documentState('99', { result: null, failed: false })).toEqual({ kind: 'missing', id: '99' })
  })

  it("says the open document couldn't be loaded when loading it failed", () => {
    expect(documentState('9', { result: outage, failed: true })).toEqual({ kind: 'failed', id: '9' })
  })
})

describe('openDocumentId', () => {
  it('is the id of the document open, whatever its state', () => {
    expect(openDocumentId({ kind: 'missing', id: '99' })).toBe('99')
  })

  it('is undefined while no document is open', () => {
    expect(openDocumentId({ kind: 'closed' })).toBeUndefined()
  })
})
