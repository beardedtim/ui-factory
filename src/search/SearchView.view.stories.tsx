import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { SearchView } from './SearchView.view'

// One story per Search state, each on a literal Search Screen: typing says what was typed, and changes nothing else.
const meta = { component: SearchView, args: { search: fn(), retry: fn() } } satisfies Meta<typeof SearchView>
export default meta

type Story = StoryObj<typeof meta>

const leavePolicy = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

export const Prompt: Story = {
  args: { state: { kind: 'prompt', query: '' } },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText('Search the documents')).toBeVisible()

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'po')

    await expect(args.search).toHaveBeenLastCalledWith('po')
    await expect(canvas.getByText('Search the documents')).toBeVisible()
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
  },
}

export const Searching: Story = {
  args: { state: { kind: 'searching', query: 'policy' } },
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('searchbox', { name: 'Search' })
    await expect(box).toHaveValue('policy')
    await expect(canvas.getByRole('status')).toHaveTextContent('Searching…')

    await userEvent.clear(box)

    await expect(canvas.getByRole('status')).toHaveTextContent('Searching…')
    await expect(canvas.queryByText('Search the documents')).toBeNull()
  },
}

export const Results: Story = {
  args: { state: { kind: 'results', query: 'policy', documents: [leavePolicy] } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    const [leave] = canvas.getAllByRole('listitem')
    await expect(leave).toHaveTextContent('Leave Policy')
    await expect(leave).toHaveTextContent('Policy')
    await expect(leave).toHaveTextContent('How to book time off.')

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), ' report')

    await expect(canvas.getAllByRole('listitem')).toHaveLength(1)
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
  },
}

export const NoResults: Story = {
  args: { state: { kind: 'no results', query: 'zzzz' } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText('No results for "zzzz"')).toBeVisible()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'z')

    await expect(canvas.getByText('No results for "zzzz"')).toBeVisible()
  },
}

export const FailedWithRetry: Story = {
  args: { state: { kind: 'failed', query: 'policy' } },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText('Search failed, try again')).toBeVisible()

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), ' report')
    await expect(canvas.getByText('Search failed, try again')).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))
    await expect(args.retry).toHaveBeenCalledOnce()
  },
}
