import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { ConversationUnavailable } from './ConversationUnavailable.view'

const meta = {
  component: ConversationUnavailable,
  args: { status: 'loading', newHref: '/assistant', onNew: fn(), onRetry: fn() },
} satisfies Meta<typeof ConversationUnavailable>
export default meta

export const Loading: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Loading conversation…')).toBeVisible()
  },
}

export const UnknownConversation: StoryObj<typeof meta> = {
  args: { status: 'not-found' },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('heading', { name: 'Conversation not found' })).toBeVisible()
    const startNew = canvas.getByRole('link', { name: 'Start a new conversation' })
    await expect(startNew).toHaveAttribute('href', '/assistant')

    await userEvent.click(startNew)

    await expect(args.onNew).toHaveBeenCalledOnce()
  },
}

export const FailsToLoad: StoryObj<typeof meta> = {
  args: { status: 'failed' },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('heading', { name: "Couldn't load this conversation" })).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await expect(args.onRetry).toHaveBeenCalledOnce()
  },
}
