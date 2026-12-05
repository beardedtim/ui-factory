import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { InAppLink } from './InAppLink.view'

const meta = {
  component: InAppLink,
  args: { href: '/assistant/c1', children: 'search for policy', onFollow: fn() },
} satisfies Meta<typeof InAppLink>
export default meta

export const APlainClickFollowsTheLinkInTheApp: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    const link = canvas.getByRole('link', { name: 'search for policy' })
    await expect(link).toHaveAttribute('href', '/assistant/c1')

    await userEvent.click(link)

    await expect(args.onFollow).toHaveBeenCalledOnce()
  },
}
