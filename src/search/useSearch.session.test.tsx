// @vitest-environment jsdom
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FoundDocument, SearchResult } from './search.logic'
import { SearchOutside, searchQueryOptions, useSearch } from './useSearch.session'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const annualReport: FoundDocument = { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Revenue for the year.' }

// A search service over two documents.
const fakeSearch = () =>
  vi.fn(async (query: string): Promise<SearchResult> => ({
    query,
    documents: [leavePolicy, annualReport].filter(({ title }) => title.toLowerCase().includes(query)),
  }))

type Session = {
  search: (query: string) => Promise<SearchResult>
  query?: string
  onQueryChange?: (query: string) => void
}

function renderSession({ search, ...options }: Session, queryClient = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <SearchOutside searchDocuments={search}>{children}</SearchOutside>
    </QueryClientProvider>
  )
  return renderHook(() => useSearch(options), { wrapper }).result
}

// Lets what is running settle: the search and the session's update.
const settle = () => act(() => vi.advanceTimersByTimeAsync(1))

// Lets typing pause, then the search settle.
async function pause() {
  await act(() => vi.advanceTimersByTimeAsync(300))
  await settle()
}

describe('useSearch', () => {
  it('shows the results for the starting Query', async () => {
    const session = renderSession({ search: fakeSearch(), query: 'policy' })
    await vi.waitFor(() =>
      expect(session.current.state).toEqual({
        kind: 'results',
        query: 'policy',
        documents: [leavePolicy],
      }),
    )
  })

  it('starts from results the host preloaded, as a server-rendered page does, without "searching"', async () => {
    const queryClient = new QueryClient()
    await queryClient.prefetchQuery(searchQueryOptions(fakeSearch(), 'policy'))
    const search = vi.fn((): Promise<SearchResult> => new Promise(() => {}))

    const session = renderSession({ search, query: 'policy' }, queryClient)
    await settle()

    expect(session.current.state).toEqual({ kind: 'results', query: 'policy', documents: [leavePolicy] })
  })

  it('keeps showing a failure the host preloaded, as a server-rendered page does, until Retry', async () => {
    const queryClient = new QueryClient()
    await queryClient.prefetchQuery(searchQueryOptions(() => Promise.reject(new Error('Search failed')), 'policy'))
    const search = fakeSearch()

    const session = renderSession({ search, query: 'policy' }, queryClient)
    await settle()
    expect(session.current.state).toEqual({ kind: 'failed', query: 'policy' })
    expect(search).not.toHaveBeenCalled()

    act(() => session.current.retry())
    await settle()
    expect(session.current.state).toEqual({ kind: 'results', query: 'policy', documents: [leavePolicy] })
  })

  it('searches after a short pause, and tells the host the new Query', async () => {
    const search = fakeSearch()
    const onQueryChange = vi.fn()
    const session = renderSession({ search, onQueryChange })

    act(() => session.current.search('report'))
    expect(search).not.toHaveBeenCalled()
    expect(onQueryChange).not.toHaveBeenCalled()
    await pause()

    expect(session.current.state).toEqual({
      kind: 'results',
      query: 'report',
      documents: [annualReport],
    })
    expect(onQueryChange).toHaveBeenCalledWith('report')
  })

  it('searches only for the last Query when typed quickly', async () => {
    const search = fakeSearch()
    const onQueryChange = vi.fn()
    const session = renderSession({ search, onQueryChange })

    act(() => session.current.search('r'))
    await act(() => vi.advanceTimersByTimeAsync(100))
    act(() => session.current.search('rep'))
    await act(() => vi.advanceTimersByTimeAsync(100))
    act(() => session.current.search('report'))
    await pause()

    expect(search.mock.calls).toEqual([['report']])
    expect(onQueryChange.mock.calls).toEqual([['report']])
  })

  it('works without a host that mirrors the Query', async () => {
    const session = renderSession({ search: fakeSearch() })

    act(() => session.current.search('policy'))
    await pause()

    expect(session.current.state).toEqual({
      kind: 'results',
      query: 'policy',
      documents: [leavePolicy],
    })
  })

  it('says when nothing matches', async () => {
    const session = renderSession({ search: fakeSearch() })

    act(() => session.current.search('zzzz'))
    await pause()

    expect(session.current.state).toEqual({ kind: 'no results', query: 'zzzz' })
  })

  it('shows the prompt for an empty Query, without searching', async () => {
    const search = fakeSearch()
    const onQueryChange = vi.fn()
    const session = renderSession({ search, query: 'policy', onQueryChange })
    await vi.waitFor(() => expect(session.current.state.kind).toBe('results'))

    act(() => session.current.search(''))
    await pause()

    expect(session.current.state).toEqual({ kind: 'prompt', query: '' })
    expect(search.mock.calls).toEqual([['policy']])
    expect(onQueryChange).toHaveBeenCalledWith('')
  })

  it('is searching in place of earlier results', async () => {
    let finishReport = () => {}
    const search = vi.fn(async (query: string): Promise<SearchResult> => {
      if (query === 'report') await new Promise<void>((resolve) => (finishReport = resolve))
      return { query, documents: query === 'policy' ? [leavePolicy] : [annualReport] }
    })
    const session = renderSession({ search, query: 'policy' })
    await vi.waitFor(() => expect(session.current.state.kind).toBe('results'))

    act(() => session.current.search('report'))
    await pause()
    expect(session.current.state).toEqual({ kind: 'searching', query: 'report' })

    finishReport()
    await settle()
    expect(session.current.state).toEqual({ kind: 'results', query: 'report', documents: [annualReport] })
  })

  it('shows the cached results for a Query it returns to at once, while it searches again', async () => {
    const found = async (query: string): Promise<SearchResult> => ({
      query,
      documents: query === 'policy' ? [leavePolicy] : [annualReport],
    })
    const search = vi
      .fn(found)
      .mockImplementationOnce(found)
      .mockImplementationOnce(found)
      .mockImplementationOnce(() => new Promise(() => {}))
    const session = renderSession({ search, query: 'policy' })
    await vi.waitFor(() => expect(session.current.state.kind).toBe('results'))
    act(() => session.current.search('report'))
    await pause()

    act(() => session.current.search('policy'))
    await pause()

    expect(session.current.state).toEqual({ kind: 'results', query: 'policy', documents: [leavePolicy] })
    expect(search.mock.calls).toEqual([['policy'], ['report'], ['policy']])
  })

  it('says at once when the search failed, and Retry runs it again', async () => {
    const search = vi.fn(async (query: string): Promise<SearchResult> => ({ query, documents: [leavePolicy] }))
    search.mockRejectedValueOnce(new Error('Search failed'))
    const session = renderSession({ search })

    act(() => session.current.search('policy'))
    await pause()
    expect(session.current.state).toEqual({ kind: 'failed', query: 'policy' })

    act(() => session.current.retry())
    await settle()
    expect(session.current.state).toEqual({
      kind: 'results',
      query: 'policy',
      documents: [leavePolicy],
    })
    expect(search.mock.calls).toEqual([['policy'], ['policy']])
  })

  it('is searching in place of the failure while Retry runs, even after earlier results', async () => {
    const found = async (query: string): Promise<SearchResult> => ({
      query,
      documents: query === 'policy' ? [leavePolicy] : [annualReport],
    })
    let finishRetry = () => {}
    const search = vi
      .fn(found)
      .mockImplementationOnce(found)
      .mockRejectedValueOnce(new Error('Search failed'))
      .mockImplementationOnce(async (query) => {
        await new Promise<void>((resolve) => (finishRetry = resolve))
        return found(query)
      })
    const session = renderSession({ search, query: 'report' })
    await vi.waitFor(() => expect(session.current.state.kind).toBe('results'))
    act(() => session.current.search('policy'))
    await pause()
    expect(session.current.state).toEqual({ kind: 'failed', query: 'policy' })

    act(() => session.current.retry())
    await settle()
    expect(session.current.state).toEqual({ kind: 'searching', query: 'policy' })

    finishRetry()
    await settle()
    expect(session.current.state).toEqual({
      kind: 'results',
      query: 'policy',
      documents: [leavePolicy],
    })
  })

  it('is searching in place of the failure while Retry runs, when the failed Query had cached results', async () => {
    const found = async (query: string): Promise<SearchResult> => ({
      query,
      documents: query === 'policy' ? [leavePolicy] : [annualReport],
    })
    const search = vi
      .fn(found)
      .mockImplementationOnce(found)
      .mockImplementationOnce(found)
      .mockRejectedValueOnce(new Error('Search failed'))
      .mockImplementationOnce(() => new Promise(() => {}))
    const session = renderSession({ search, query: 'policy' })
    await vi.waitFor(() => expect(session.current.state.kind).toBe('results'))
    act(() => session.current.search('report'))
    await pause()
    act(() => session.current.search('policy'))
    await pause()
    expect(session.current.state).toEqual({ kind: 'failed', query: 'policy' })

    act(() => session.current.retry())
    await settle()

    expect(session.current.state).toEqual({ kind: 'searching', query: 'policy' })
  })

  it('keeps showing a failure when the user returns to the window, until Retry', async () => {
    const search = vi.fn(async (query: string): Promise<SearchResult> => ({ query, documents: [leavePolicy] }))
    search.mockRejectedValueOnce(new Error('Search failed'))
    const session = renderSession({ search })
    act(() => session.current.search('policy'))
    await pause()

    act(() => focusManager.setFocused(false))
    act(() => focusManager.setFocused(true))
    await settle()

    expect(session.current.state).toEqual({ kind: 'failed', query: 'policy' })
    act(() => focusManager.setFocused(undefined))
  })
})

describe('two Search sessions on one screen', () => {
  it('each keeps its own Query and results', async () => {
    const sessions: Record<string, ReturnType<typeof useSearch>> = {}
    const Shows = ({ name }: { name: string }) => {
      sessions[name] = useSearch({ query: 'policy' })
      return null
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SearchOutside searchDocuments={fakeSearch()}>
          <Shows name="left" />
        </SearchOutside>
        <SearchOutside searchDocuments={fakeSearch()}>
          <Shows name="right" />
        </SearchOutside>
      </QueryClientProvider>,
    )
    await vi.waitFor(() => expect(sessions.right.state.kind).toBe('results'))

    act(() => sessions.left.search('report'))
    await pause()

    expect(sessions.left.state).toEqual({
      kind: 'results',
      query: 'report',
      documents: [annualReport],
    })
    expect(sessions.right.state).toEqual({
      kind: 'results',
      query: 'policy',
      documents: [leavePolicy],
    })
  })
})
