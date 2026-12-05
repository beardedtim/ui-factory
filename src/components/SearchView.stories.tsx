import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { SearchView } from './SearchView'

const meta = { component: SearchView } satisfies Meta<typeof SearchView>
export default meta

const leavePolicy = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

export const ShowsTheQueryAndItsResults: StoryObj<typeof meta> = {
  args: { state: { kind: 'results', query: 'policy', documents: [leavePolicy] }, onSearch: fn() },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    const [leave] = canvas.getAllByRole('listitem')
    await expect(leave).toHaveTextContent('Leave Policy')
    await expect(leave).toHaveTextContent('Policy')
    await expect(leave).toHaveTextContent('How to book time off.')
  },
}

export const SaysWhatIsTyped: StoryObj<typeof meta> = {
  args: { state: { kind: 'prompt', query: '' }, onSearch: fn() },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'po')

    await expect(args.onSearch).toHaveBeenLastCalledWith('po')
  },
}

export const ShowsTheQueryReadOnlyWhenTheUserCannotSearch: StoryObj<typeof meta> = {
  args: { state: { kind: 'no results', query: 'zzzz' } },
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('searchbox', { name: 'Search' })
    await expect(box).toHaveAttribute('readonly')

    await userEvent.type(box, 'policy')

    await expect(box).toHaveValue('zzzz')
    await expect(canvas.getByText('No results for "zzzz"')).toBeVisible()
  },
}
