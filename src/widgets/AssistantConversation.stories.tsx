import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import type { ConversationRecord } from '../core/assistant'
import { AssistantChat } from './AssistantChat'
import { AssistantConversation } from './AssistantConversation'
import { storyConversations, withConversations } from './withAssistant'

// The Conversation at the address, with its chat in it.
const meta = {
  component: AssistantConversation,
  args: { children: <AssistantChat /> },
} satisfies Meta<typeof AssistantConversation>
export default meta

const policy: ConversationRecord = {
  id: 'c1',
  title: 'search for policy',
  turns: [{ question: 'search for policy', reply: 'I found 5 documents for "policy".' }],
  workspace: undefined,
}

const messages = (canvas: { queryAllByRole: (role: 'listitem') => HTMLElement[] }) =>
  canvas.queryAllByRole('listitem').map((message) => message.textContent)

export const ReloadingAConversation: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...storyConversations({ conversations: [policy] }), conversationId: 'c1' })],
  play: async ({ canvas }) => {
    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'I found 5 documents for "policy".']))
  },
}

const opening = fn()
export const ANewConversationGetsItsOwnAddress: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...storyConversations({}), onOpen: opening })],
  play: async ({ canvas, userEvent }) => {
    await expect(messages(canvas)).toEqual([])

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'search for policy{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'Done.']))
    await expect(opening.mock.calls).toEqual([['new', { replace: true }]])
  },
}

const leaving = fn()
export const UnknownConversation: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...storyConversations({}), conversationId: 'nope', onOpen: leaving })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByRole('heading', { name: 'Conversation not found' })).toBeVisible()

    await userEvent.click(canvas.getByRole('link', { name: 'Start a new conversation' }))

    await expect(leaving.mock.calls).toEqual([[undefined, { replace: false }]])
  },
}

const failing = storyConversations({ conversations: [policy], fails: true })
export const FailsToLoad: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...failing, conversationId: 'c1' })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByRole('heading', { name: "Couldn't load this conversation" })).toBeVisible()
    failing.recover()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'I found 5 documents for "policy".']))
  },
}
