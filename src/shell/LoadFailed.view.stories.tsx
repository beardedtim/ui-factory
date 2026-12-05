import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { LoadFailed } from './LoadFailed.view'

const meta = { component: LoadFailed } satisfies Meta<typeof LoadFailed>
export default meta

export const RetriesWhenRetryIsClicked: StoryObj<typeof meta> = {
  args: { onRetry: fn() },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('heading', { name: "Couldn't load the app" })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))
    await expect(args.onRetry).toHaveBeenCalledOnce()
  },
}
