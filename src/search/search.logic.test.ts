import { describe, expect, it } from 'vitest'
import type { FoundDocument } from './search.logic'
import { searchState } from './search.logic'

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

describe('searchState', () => {
  it('asks for a Query when the Query is empty', () => {
    expect(searchState('', { result: { query: 'policy', documents: [leavePolicy] }, failed: false })).toEqual({
      kind: 'prompt',
      query: '',
    })
  })

  it('shows the documents that match', () => {
    expect(searchState('policy', { result: { query: 'policy', documents: [leavePolicy] }, failed: false })).toEqual({
      kind: 'results',
      query: 'policy',
      documents: [leavePolicy],
    })
  })

  it('says when nothing matches', () => {
    expect(searchState('zzzz', { result: { query: 'zzzz', documents: [] }, failed: false })).toEqual({
      kind: 'no results',
      query: 'zzzz',
    })
  })

  it('says when the search failed', () => {
    expect(searchState('policy', { result: undefined, failed: true })).toEqual({ kind: 'failed', query: 'policy' })
  })

  it('says the search failed, even with earlier results for the Query', () => {
    expect(searchState('policy', { result: { query: 'policy', documents: [leavePolicy] }, failed: true })).toEqual({
      kind: 'failed',
      query: 'policy',
    })
  })

  it('is searching until the Query has a result', () => {
    expect(searchState('policy', { result: undefined, failed: false })).toEqual({ kind: 'searching', query: 'policy' })
  })
})
