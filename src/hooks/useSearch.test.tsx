// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SearchResult } from '../core/search'
import { SearchProvider, useSearch } from './useSearch'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const policyResult: SearchResult = {
  query: 'policy',
  documents: [{ id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }],
}

function renderSearch(onQueryChange: (query: string) => void, { failed = false, onRetry = () => {} } = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SearchProvider result={policyResult} failed={failed} onQueryChange={onQueryChange} onRetry={onRetry}>
      {children}
    </SearchProvider>
  )
  return renderHook(() => useSearch(), { wrapper }).result
}

describe('useSearch', () => {
  it('gives the result of the current search', () => {
    const search = renderSearch(vi.fn())
    expect(search.current.result).toEqual(policyResult)
  })

  it('searches after a short pause', () => {
    const onQueryChange = vi.fn()
    const search = renderSearch(onQueryChange)
    act(() => search.current.search('report'))
    expect(onQueryChange).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(300))
    expect(onQueryChange).toHaveBeenCalledWith('report')
  })

  it('searches only for the last query when typed quickly', () => {
    const onQueryChange = vi.fn()
    const search = renderSearch(onQueryChange)
    act(() => search.current.search('r'))
    act(() => vi.advanceTimersByTime(100))
    act(() => search.current.search('rep'))
    act(() => vi.advanceTimersByTime(100))
    act(() => search.current.search('report'))
    act(() => vi.advanceTimersByTime(300))
    expect(onQueryChange.mock.calls).toEqual([['report']])
  })

  it('tells that the search failed, and retries it', () => {
    const onRetry = vi.fn()
    const search = renderSearch(vi.fn(), { failed: true, onRetry })
    expect(search.current.failed).toBe(true)
    act(() => search.current.retry())
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
