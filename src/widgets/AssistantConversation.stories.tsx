import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import type { ConversationRecord } from '../core/assistant'
import { AssistantChat } from './AssistantChat'
import { AssistantConversation } from './AssistantConversation'
import { fakeAssistantApi } from '../fakes/assistantApi'
import { withAddresses } from './withAddresses'
import { withConversations } from './withAssistant'

// The Conversation at the address, with its chat in it.
const meta = {
  component: AssistantConversation,
  args: { children: <AssistantChat /> },
  decorators: [withAddresses],
} satisfies Meta<typeof AssistantConversation>
export default meta

const policy: ConversationRecord = {
  id: 'c1',
  title: 'search for policy',
  turns: [{ question: 'search for policy', parts: [{ type: 'text', text: 'I found 5 documents for "policy".' }] }],
  workspace: undefined,
}

const messages = (canvas: { queryAllByRole: (role: 'listitem') => HTMLElement[] }) =>
  canvas.queryAllByRole('listitem').map((message) => message.textContent)

export const ReloadingAConversation: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...fakeAssistantApi({ conversations: [policy] }), conversationId: 'c1' })],
  play: async ({ canvas }) => {
    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'I found 5 documents for "policy".']))
    await expect(canvas.queryAllByRole('group')).toEqual([])
  },
}

const thinkFirst: ConversationRecord = {
  id: 'c2',
  title: 'think first',
  turns: [
    {
      question: 'think first',
      parts: [
        { type: 'thinking', text: 'I should look up the policies first.' },
        {
          type: 'step',
          title: 'Searched for "policy" · 2 documents',
          detail: ['Annual Leave Policy', 'Expenses Policy'],
        },
        { type: 'step', title: 'Read "Annual Leave Policy"', failed: true },
        { type: 'text', text: 'I found 2 documents about "policy".' },
      ],
    },
  ],
  workspace: undefined,
}

export const ReopenedConversationShowsItsTimeline: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...fakeAssistantApi({ conversations: [thinkFirst] }), conversationId: 'c2' })],
  play: async ({ canvas, userEvent }) => {
    const reply = await canvas.findByText('I found 2 documents about "policy".')
    const parts = canvas.getAllByRole('group').map((part) => part.getAttribute('aria-label'))
    await expect(parts).toEqual(['Thought', 'Searched for "policy" · 2 documents', 'Read "Annual Leave Policy"'])
    await expect(canvas.getByRole('button', { name: 'Thought' })).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByText('I should look up the policies first.')).toBeNull()
    await expect(canvas.queryByText('Annual Leave Policy')).toBeNull()
    await expect(canvas.getByRole('img', { name: 'Failed' })).toBeVisible()
    await expect(reply).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Thought' }))
    await userEvent.click(canvas.getByRole('button', { name: /Searched for "policy"/ }))

    await expect(canvas.getByText('I should look up the policies first.')).toBeVisible()
    await expect(canvas.getByText('Annual Leave Policy')).toBeVisible()
    await expect(canvas.getByText('Expenses Policy')).toBeVisible()
  },
}

const opening = fn()
export const ANewConversationGetsItsOwnAddress: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...fakeAssistantApi({}), onOpen: opening })],
  play: async ({ canvas, userEvent }) => {
    await expect(messages(canvas)).toEqual([])

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'search for policy{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'Done.']))
    // The fake lives as long as the story file, so a story run again gets the next new Conversation.
    await expect(opening.mock.calls).toEqual([[expect.stringMatching(/^new-\d+$/), { replace: true }]])
  },
}

const leaving = fn()
export const UnknownConversation: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...fakeAssistantApi({}), conversationId: 'nope', onOpen: leaving })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByRole('heading', { name: 'Conversation not found' })).toBeVisible()

    const startNew = canvas.getByRole('link', { name: 'Start a new conversation' })
    await expect(startNew).toHaveAttribute('href', '/ask')

    await userEvent.click(startNew)

    await expect(leaving.mock.calls).toEqual([[undefined, { replace: false }]])
  },
}

const failing = fakeAssistantApi({ conversations: [policy], fails: true })
export const FailsToLoad: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...failing, conversationId: 'c1' })],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByRole('heading', { name: "Couldn't load this conversation" })).toBeVisible()
    failing.recover()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'I found 5 documents for "policy".']))
  },
}
