import { describe, expect, it, vi } from 'vitest'
import type { Document } from '../core/search'
import { allOff } from './devSwitches.server'
import { findDocuments, matchDocuments, searchAnswer } from './search.server'

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const annualReport: Document = { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Covers the travel policy.' }
const onboarding: Document = { id: '3', title: 'Onboarding Guide', type: 'Guide', snippet: 'Your first week.' }
const documents = [leavePolicy, annualReport, onboarding]

describe('matchDocuments', () => {
  it('finds every document whose title or snippet contains the query', () => {
    expect(matchDocuments(documents, 'policy')).toEqual([leavePolicy, annualReport])
  })

  it("finds the same documents whatever the query's case", () => {
    expect(matchDocuments(documents, 'POLICY')).toEqual([leavePolicy, annualReport])
  })

  it('finds nothing for an empty query', () => {
    expect(matchDocuments(documents, '')).toEqual([])
  })
})

describe('findDocuments', () => {
  it('searches the documents it is given', () => {
    expect(findDocuments('policy', { documents, switches: allOff })).toEqual({
      query: 'policy',
      documents: [leavePolicy, annualReport],
    })
  })

  it('fails while search.fails is on', () => {
    expect(() => findDocuments('policy', { documents, switches: { ...allOff, 'search.fails': true } })).toThrow(
      'Search failed',
    )
  })
})

describe('searchAnswer', () => {
  it('answers with the documents it is given that match the query', async () => {
    expect(await searchAnswer('guide', { documents, switches: allOff })).toEqual({ query: 'guide', documents: [onboarding] })
  })

  it('fails while search.fails is on', async () => {
    await expect(searchAnswer('policy', { documents, switches: { ...allOff, 'search.fails': true } })).rejects.toThrow(
      'Search failed',
    )
  })

  it('takes 2 seconds while search.slow is on', async () => {
    vi.useFakeTimers()
    let done = false
    void searchAnswer('policy', { documents, switches: { ...allOff, 'search.slow': true } }).then(() => (done = true))

    await vi.advanceTimersByTimeAsync(1999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    vi.useRealTimers()
  })

  it('takes its pace instead, while search.slow is on with a pace set', async () => {
    vi.useFakeTimers()
    let done = false
    const needs = { documents, switches: { ...allOff, 'search.slow': true }, paces: { event: 1, step: 1, search: 50 } }
    void searchAnswer('policy', needs).then(() => (done = true))

    await vi.advanceTimersByTimeAsync(49)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    vi.useRealTimers()
  })

  it('takes no time while search.slow is off', async () => {
    vi.useFakeTimers()
    let done = false
    void searchAnswer('policy', { documents, switches: allOff }).then(() => (done = true))

    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(true)
    vi.useRealTimers()
  })
})
