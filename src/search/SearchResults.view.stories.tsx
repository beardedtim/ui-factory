import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { SearchResults } from './SearchResults.view'

const meta = { component: SearchResults } satisfies Meta<typeof SearchResults>
export default meta

export const ShowsTitleTypeAndSnippetOfEachDocument: StoryObj<typeof meta> = {
  args: {
    documents: [
      { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' },
      { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Covers the travel policy.' },
    ],
  },
  play: async ({ canvas }) => {
    const [leave, report] = canvas.getAllByRole('listitem')
    await expect(leave).toHaveTextContent('Leave Policy')
    await expect(leave).toHaveTextContent('Policy')
    await expect(leave).toHaveTextContent('How to book time off.')
    await expect(report).toHaveTextContent('Annual Report')
    await expect(report).toHaveTextContent('Report')
    await expect(report).toHaveTextContent('Covers the travel policy.')
  },
}

export const OpensEachResultsDocumentAndHighlightsTheOpenedOne: StoryObj<typeof meta> = {
  args: {
    documents: [
      { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' },
      { id: '2', title: 'Annual Report', type: 'Report', snippet: 'Covers the travel policy.' },
    ],
    opened: '2',
    open: fn(),
  },
  play: async ({ args, canvas, userEvent }) => {
    const [leave, report] = canvas.getAllByRole('listitem')
    await expect(report).toHaveAttribute('aria-current', 'true')
    await expect(leave).not.toHaveAttribute('aria-current')

    await userEvent.click(canvas.getByRole('button', { name: 'Leave Policy' }))

    await expect(args.open).toHaveBeenCalledWith('1')
  },
}

export const OpensNothingWithoutOpen: StoryObj<typeof meta> = {
  args: { documents: [{ id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('listitem')).toHaveTextContent('Leave Policy')
    await expect(canvas.queryByRole('button')).toBeNull()
  },
}
