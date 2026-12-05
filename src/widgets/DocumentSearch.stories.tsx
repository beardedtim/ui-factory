import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import type { Document } from '../core/search'
import { DocumentSearch } from './DocumentSearch'
import { withSearch } from './withSearch'

const meta = { component: DocumentSearch } satisfies Meta<typeof DocumentSearch>
export default meta

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const annualReport: Document = { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Covers the travel policy.' }
const salesReport: Document = { id: '3', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }

// The documents each Query finds in these stories; any other Query finds none.
const results = { policy: [leavePolicy, annualReport], report: [annualReport, salesReport] }

export const AsksForAQueryWhenThereIsNone: StoryObj<typeof meta> = {
  decorators: [withSearch({ results })],
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText('Search the documents')).toBeVisible()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')

    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
  },
}

export const ShowsTheResultsForTheQuery: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, query: 'policy' })],
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('searchbox', { name: 'Search' })
    await expect(box).toHaveValue('policy')
    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
    const [leave, report] = canvas.getAllByRole('listitem')
    await expect(leave).toHaveTextContent('Leave Policy')
    await expect(leave).toHaveTextContent('Policy')
    await expect(leave).toHaveTextContent('How to book time off.')
    await expect(report).toHaveTextContent('Annual Report')

    await userEvent.clear(box)
    await userEvent.type(box, 'report')

    await expect(await canvas.findByText('Sales Report')).toBeVisible()
    await expect(canvas.queryByText('Leave Policy')).toBeNull()
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
  },
}

export const AsksForAQueryAgainWhenTheBoxIsCleared: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, query: 'policy' })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText('Leave Policy')).toBeVisible()

    await userEvent.clear(canvas.getByRole('searchbox', { name: 'Search' }))

    await expect(await canvas.findByText('Search the documents')).toBeVisible()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)
  },
}

export const SaysItIsSearchingInPlaceOfEarlierResults: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, query: 'policy', slow: 'report' })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
    const status = canvas.getByRole('status')
    await expect(status).toBeEmptyDOMElement()

    const box = canvas.getByRole('searchbox', { name: 'Search' })
    await userEvent.clear(box)
    await userEvent.type(box, 'report')

    await waitFor(() => expect(status).toHaveTextContent('Searching…'))
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)
  },
}

export const SaysItIsSearchingInPlaceOfThePrompt: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, slow: 'policy' })],
  play: async ({ canvas, userEvent }) => {
    const status = canvas.getByRole('status')
    await expect(status).toBeEmptyDOMElement()

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')

    await waitFor(() => expect(status).toHaveTextContent('Searching…'))
    await expect(canvas.queryByText('Search the documents')).toBeNull()
  },
}

export const SaysItIsSearchingInPlaceOfNoResults: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, query: 'zzzz', slow: 'policy' })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText('No results for "zzzz"')).toBeVisible()

    const box = canvas.getByRole('searchbox', { name: 'Search' })
    await userEvent.clear(box)
    await userEvent.type(box, 'policy')

    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Searching…'))
    await expect(canvas.queryByText('No results for "zzzz"')).toBeNull()
  },
}

export const ShowsThePromptWhenTheBoxIsClearedWhileSearching: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, slow: 'report' })],
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('searchbox', { name: 'Search' })
    const status = canvas.getByRole('status')
    await userEvent.type(box, 'report')
    await waitFor(() => expect(status).toHaveTextContent('Searching…'))

    await userEvent.clear(box)

    await expect(await canvas.findByText('Search the documents')).toBeVisible()
    await expect(status).toBeEmptyDOMElement()
  },
}

const queryChanged = fn()
export const TellsTheHostTheNewQuery: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, onQueryChange: queryChanged })],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')

    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
    await expect(queryChanged.mock.calls).toEqual([['policy']])
  },
}

export const SaysWhenNothingMatches: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, query: 'zzzz' })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText('No results for "zzzz"')).toBeVisible()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)

    const box = canvas.getByRole('searchbox', { name: 'Search' })
    await userEvent.clear(box)
    await userEvent.type(box, 'policy')

    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
  },
}

export const SaysWhenTheSearchFailedAndOffersRetry: StoryObj<typeof meta> = {
  decorators: [withSearch({ results, query: 'policy', fails: true })],
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(await canvas.findByText('Search failed, try again')).toBeVisible()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await expect(await canvas.findByText('Search failed, try again')).toBeVisible()
  },
}
