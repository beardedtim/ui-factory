import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { Document } from '../core/search'
import { matchDocuments, searchFixture, slowDown } from './search.server'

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

describe('searchFixture', () => {
  it('searches the fixture documents', () => {
    expect(searchFixture('zzzz', 'no-such-flag')).toEqual({ query: 'zzzz', documents: [] })
  })

  it('fails while the fail flag file exists', async () => {
    const flag = join(await mkdtemp(join(tmpdir(), 'search-')), '.search-fails')
    await writeFile(flag, '')
    expect(() => searchFixture('policy', flag)).toThrow('Search failed')
  })
})

describe('slowDown', () => {
  it('takes 2 seconds while the slow flag file exists', async () => {
    const flag = join(await mkdtemp(join(tmpdir(), 'search-')), '.search-slow')
    await writeFile(flag, '')
    vi.useFakeTimers()
    let done = false
    void slowDown(flag).then(() => (done = true))

    await vi.advanceTimersByTimeAsync(1999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    vi.useRealTimers()
  })

  it('takes no time without the slow flag file', async () => {
    vi.useFakeTimers()
    let done = false
    void slowDown('no-such-flag').then(() => (done = true))

    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(true)
    vi.useRealTimers()
  })
})
