import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { AssistantChat } from './AssistantChat.view'

// One story per state of the chat, each on a literal part of the Assistant Screen: asking, stopping and retrying say
// what was asked for, and change nothing else.
const meta = {
  component: AssistantChat,
  args: { conversation: [], ask: fn(), stop: fn(), retry: fn() },
} satisfies Meta<typeof AssistantChat>
export default meta

type Story = StoryObj<typeof meta>

const messages = (canvas: { queryAllByRole: (role: 'listitem') => HTMLElement[] }) =>
  canvas.queryAllByRole('listitem').map((message) => message.textContent)

export const AnEmptyConversation: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(messages(canvas)).toEqual([])
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await expect(args.ask).toHaveBeenLastCalledWith('hello')
    await expect(messages(canvas)).toEqual([])
  },
}

export const AReplyBeingWritten: Story = {
  args: { conversation: [{ question: 'hello', parts: [{ type: 'text', text: 'I can search ' }], status: 'replying' }] },
  play: async ({ args, canvas, userEvent }) => {
    await expect(messages(canvas)).toEqual(['hello', 'I can search'])
    await expect(canvas.queryByRole('button', { name: 'Send' })).toBeNull()

    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))

    await expect(args.stop).toHaveBeenCalledOnce()
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeVisible()
  },
}

export const StepsAndThinking: Story = {
  args: {
    conversation: [
      {
        question: 'research policy',
        parts: [
          { type: 'thinking', text: 'I should look up the policies first.' },
          { type: 'step', id: 's1', title: 'Searched for "policy" · 2 documents', detail: ['Leave Policy'], status: 'done' },
          { type: 'step', id: 's2', title: 'Reading "Leave Policy"', status: 'running' },
        ],
        status: 'replying',
      },
    ],
  },
  play: async ({ canvas }) => {
    const parts = canvas.getAllByRole('group').map((part) => part.getAttribute('aria-label'))
    await expect(parts).toEqual(['Thought', 'Searched for "policy" · 2 documents', 'Reading "Leave Policy"'])
    await expect(canvas.getByRole('status', { name: 'Running' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeVisible()
  },
}

export const AFailedReply: Story = {
  args: { conversation: [{ question: 'hello', parts: [], status: 'failed' }] },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText('Something went wrong, try again')).toBeVisible()
    await expect(messages(canvas)).toEqual(['hello'])

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await expect(args.retry).toHaveBeenCalledOnce()
    await expect(canvas.getByText('Something went wrong, try again')).toBeVisible()
  },
}
