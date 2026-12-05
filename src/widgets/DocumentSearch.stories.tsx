import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import type { SearchResult } from '../core/search'
import { DocumentSearch } from './DocumentSearch'
import { withSearch } from './withSearch'

const meta = { component: DocumentSearch } satisfies Meta<typeof DocumentSearch>
export default meta

const noSearch: SearchResult = { query: '', documents: [] }

const policyResult: SearchResult = {
  query: 'policy',
  documents: [
    { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' },
    { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Covers the travel policy.' },
  ],
}

export const AsksForAQueryWhenThereIsNone: StoryObj<typeof meta> = {
  decorators: [withSearch(noSearch)],
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Search the documents')).toBeVisible()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)
  },
}

export const ShowsTheResultsForTheQuery: StoryObj<typeof meta> = {
  decorators: [withSearch(policyResult)],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    const [leave, report] = canvas.getAllByRole('listitem')
    await expect(leave).toHaveTextContent('Leave Policy')
    await expect(leave).toHaveTextContent('How to book time off.')
    await expect(report).toHaveTextContent('Annual Report')
  },
}

const searched = fn()
export const SearchesForWhatTheUserTyped: StoryObj<typeof meta> = {
  decorators: [withSearch(noSearch, { onQueryChange: searched })],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')
    await waitFor(() => expect(searched).toHaveBeenCalledWith('policy'))
  },
}

export const SaysWhenNothingMatches: StoryObj<typeof meta> = {
  decorators: [withSearch({ query: 'zzzz', documents: [] })],
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No results for "zzzz"')).toBeVisible()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)
  },
}

const retried = fn()
export const SaysWhenTheSearchFailedAndRetriesIt: StoryObj<typeof meta> = {
  decorators: [withSearch({ query: 'policy', documents: [] }, { failed: true, onRetry: retried })],
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(canvas.getByText('Search failed, try again')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))
    await expect(retried).toHaveBeenCalledOnce()
  },
}
