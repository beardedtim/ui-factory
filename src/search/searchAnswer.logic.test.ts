import { describe, expect, it, vi } from 'vitest'
import type { FoundDocument } from './search.logic'
import { fakeDocuments } from './fakeDocuments.logic'
import { documentsFor, searchAnswer } from './searchAnswer.logic'

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const annualReport: FoundDocument = { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Covers the travel policy.' }
const onboarding: FoundDocument = { id: '3', title: 'Onboarding Guide', type: 'Guide', snippet: 'Your first week.' }
const allOff = { 'search.fails': false, 'search.slow': false }
const find = fakeDocuments([leavePolicy, annualReport, onboarding])

describe('documentsFor', () => {
  it('finds the documents for the Query with what it is given', async () => {
    expect(await documentsFor('policy', { find, switches: allOff })).toEqual([leavePolicy, annualReport])
  })

  it('finds nothing for an empty Query, without searching', async () => {
    const unreachable = async () => {
      throw new Error('searched')
    }
    expect(await documentsFor('', { find: unreachable, switches: allOff })).toEqual([])
  })

  it('fails while search.fails is on', async () => {
    await expect(documentsFor('policy', { find, switches: { ...allOff, 'search.fails': true } })).rejects.toThrow(
      'Search failed',
    )
  })
})

describe('searchAnswer', () => {
  it('answers with the documents found for the Query', async () => {
    expect(await searchAnswer('guide', { find, switches: allOff })).toEqual({ query: 'guide', documents: [onboarding] })
  })

  it('fails while search.fails is on', async () => {
    await expect(searchAnswer('policy', { find, switches: { ...allOff, 'search.fails': true } })).rejects.toThrow(
      'Search failed',
    )
  })

  it('takes 2 seconds while search.slow is on', async () => {
    vi.useFakeTimers()
    let done = false
    void searchAnswer('policy', { find, switches: { ...allOff, 'search.slow': true } }).then(() => (done = true))

    await vi.advanceTimersByTimeAsync(1999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    vi.useRealTimers()
  })

  it('takes its pace instead, while search.slow is on with a pace set', async () => {
    vi.useFakeTimers()
    let done = false
    const needs = { find, switches: { ...allOff, 'search.slow': true }, paces: { search: 50 } }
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
    void searchAnswer('policy', { find, switches: allOff }).then(() => (done = true))

    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(true)
    vi.useRealTimers()
  })
})
