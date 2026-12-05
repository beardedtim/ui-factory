import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { SearchBox } from './SearchBox.view'

const meta = { component: SearchBox } satisfies Meta<typeof SearchBox>
export default meta

export const ShowsTheQuery: StoryObj<typeof meta> = {
  args: { defaultValue: 'policy', onChange: fn() },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
  },
}

export const SaysWhatIsTyped: StoryObj<typeof meta> = {
  args: { defaultValue: '', onChange: fn() },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'po')
    await expect(args.onChange).toHaveBeenLastCalledWith('po')
  },
}
