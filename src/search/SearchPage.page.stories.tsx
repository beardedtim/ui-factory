import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import type { FakeSearch } from './fakeSearchDocuments.logic'
import type { Document } from './search.logic'
import { SearchPage } from './SearchPage.page'

// The whole of Search, its real session searching the Fake documents each story's `parameters.search` holds.
const meta = { component: SearchPage } satisfies Meta<typeof SearchPage>
export default meta

type Story = StoryObj<typeof meta>

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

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
