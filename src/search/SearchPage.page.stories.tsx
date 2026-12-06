import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { Document } from '../documents/document.logic'
import type { FakeDocuments } from '../documents/fakeReadDocument.logic'
import type { FakeSearch } from './fakeSearchDocuments.logic'
import type { FoundDocument } from './search.logic'
import { SearchPage } from './SearchPage.page'

// The whole of Search, its real sessions searching the Fake documents each story's `parameters.search` holds, and
// reading those `parameters.documents` holds.
const meta = {
  component: SearchPage,
  args: { onQueryChange: fn(), onDocumentChange: fn() },
} satisfies Meta<typeof SearchPage>
export default meta

type Story = StoryObj<typeof meta>

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

export const SearchesTheDocuments: Story = {
  parameters: { search: { results: { policy: [leavePolicy] } } satisfies FakeSearch },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('heading', { name: 'Search' })).toBeVisible()

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')

    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
  },
}

export const SaysItIsSearching: Story = {
  parameters: { search: { slow: 'policy' } satisfies FakeSearch },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')

    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Searching…'))
  },
}

export const SaysWhenTheSearchFailed: Story = {
  parameters: { search: { fails: true } satisfies FakeSearch },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')

    await expect(await canvas.findByText('Search failed, try again')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Retry' })).toBeVisible()
  },
}

export const StartsFromTheQueryItIsGiven: Story = {
  args: { query: 'policy' },
  parameters: { search: { results: { policy: [leavePolicy] } } satisfies FakeSearch },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
  },
}

const outageResult: FoundDocument = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  snippet: 'Why the website was down.',
}
const salesResult: FoundDocument = { id: '7', title: 'Quarterly Sales Report', type: 'Report', snippet: 'Sales by region.' }
const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '## What happened\n\nThe certificate **expired** overnight.' },
}
const sales: Document = {
  id: '7',
  title: 'Quarterly Sales Report',
  type: 'Report',
  summary: 'Sales by region.',
  body: { format: 'markdown', text: '## Sales by region\n\nSales rose in the North.' },
}
const reports = { results: { report: [outageResult, salesResult] } } satisfies FakeSearch

const panel = (canvasElement: HTMLElement) => within(canvasElement).getByRole('complementary', { name: 'Document' })
const result = (canvasElement: HTMLElement, title: string) =>
  within(canvasElement)
    .getAllByRole('listitem')
    .find((item) => item.textContent?.includes(title)) as HTMLElement

export const OpensAResultsDocumentBesideTheResults: Story = {
  args: { query: 'report' },
  parameters: { search: reports, documents: { documents: [outage, sales] } satisfies FakeDocuments },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await expect(canvas.queryByRole('complementary', { name: 'Document' })).toBeNull()

    await userEvent.click(await canvas.findByRole('button', { name: 'Incident Report: Website Outage' }))

    await expect(await within(panel(canvasElement)).findByRole('heading', { name: 'What happened' })).toBeVisible()
    await expect(within(panel(canvasElement)).getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
    await expect(panel(canvasElement)).toHaveTextContent('Report')
    await expect(result(canvasElement, 'Incident Report')).toHaveAttribute('aria-current', 'true')
    await expect(args.onDocumentChange).toHaveBeenLastCalledWith('9')
  },
}

export const SwitchesToAnotherResultsDocument: Story = {
  args: { query: 'report', documentId: '9' },
  parameters: { search: reports, documents: { documents: [outage, sales] } satisfies FakeDocuments },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await expect(await within(panel(canvasElement)).findByRole('heading', { name: 'What happened' })).toBeVisible()

    await userEvent.click(await canvas.findByRole('button', { name: 'Quarterly Sales Report' }))

    await expect(await within(panel(canvasElement)).findByRole('heading', { name: 'Sales by region' })).toBeVisible()
    await expect(result(canvasElement, 'Quarterly Sales Report')).toHaveAttribute('aria-current', 'true')
    await expect(result(canvasElement, 'Incident Report')).not.toHaveAttribute('aria-current')
    await expect(args.onDocumentChange).toHaveBeenLastCalledWith('7')
  },
}

export const ClosesTheDocument: Story = {
  args: { query: 'report', documentId: '9' },
  parameters: { search: reports, documents: { documents: [outage, sales] } satisfies FakeDocuments },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await expect(await within(panel(canvasElement)).findByRole('heading', { name: 'What happened' })).toBeVisible()
    await expect(result(canvasElement, 'Incident Report')).toHaveAttribute('aria-current', 'true')

    await userEvent.click(canvas.getByRole('button', { name: 'Close the document' }))

    await expect(canvas.queryByRole('complementary', { name: 'Document' })).toBeNull()
    await expect(result(canvasElement, 'Incident Report')).not.toHaveAttribute('aria-current')
    await expect(args.onDocumentChange).toHaveBeenLastCalledWith(undefined)
  },
}

export const SaysTheDocumentIsLoading: Story = {
  args: { query: 'report' },
  parameters: { search: reports, documents: { slow: '9' } satisfies FakeDocuments },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Incident Report: Website Outage' }))

    await expect(within(panel(canvasElement)).getByRole('status')).toHaveTextContent('Loading the document…')
  },
}

export const SaysADocumentDoesNotExist: Story = {
  args: { query: 'report', documentId: '99' },
  parameters: { search: reports, documents: { documents: [outage] } satisfies FakeDocuments },
  play: async ({ canvasElement }) => {
    await expect(await within(panel(canvasElement)).findByText("This document doesn't exist")).toBeVisible()
  },
}

export const SaysTheDocumentCouldNotBeLoaded: Story = {
  args: { query: 'report' },
  parameters: { search: reports, documents: { fails: true } satisfies FakeDocuments },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Incident Report: Website Outage' }))

    await expect(await within(panel(canvasElement)).findByText("This document couldn't be loaded")).toBeVisible()
    await expect(within(panel(canvasElement)).getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2)
  },
}
