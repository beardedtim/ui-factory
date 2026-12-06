import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { ConversationRecord } from './assistant.logic'
import { AssistantPage } from './AssistantPage.page'
import type { FakeAssistantApi } from './fakeAssistantApi.logic'

// The Conversation at the address on the Assistant page, its real sessions talking to the fake Assistant API each
// story's `parameters.assistant` holds. A story pulls the fake's switches as `loaded.assistant`.
const meta = {
  component: AssistantPage,
  args: { onOpen: fn() },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AssistantPage>
export default meta

type Story = StoryObj<typeof meta>
type Canvas = Parameters<NonNullable<Story['play']>>[0]['canvas']

const policy: ConversationRecord = {
  id: 'c1',
  title: 'search for policy',
  turns: [{ question: 'search for policy', parts: [{ type: 'text', text: 'I found 5 documents for "policy".' }] }],
  workspace: undefined,
}

const messages = (canvas: Canvas) =>
  within(canvas.getByRole('region', { name: 'Chat' }))
    .queryAllByRole('listitem')
    .map((message) => message.textContent)

export const ReloadingAConversation: Story = {
  args: { conversationId: 'c1' },
  parameters: { assistant: { conversations: [policy] } satisfies FakeAssistantApi },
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

export const ReopenedConversationShowsItsTimeline: Story = {
  args: { conversationId: 'c2' },
  parameters: { assistant: { conversations: [thinkFirst] } satisfies FakeAssistantApi },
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

export const ANewConversationGetsItsOwnAddress: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(messages(canvas)).toEqual([])

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'search for policy{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'Done.']))
    await expect(args.onOpen.mock.calls).toEqual([['new-1', { replace: true }]])
    await expect(await canvas.findByRole('link', { name: 'search for policy' })).toHaveAttribute('aria-current', 'page')
  },
}

export const UnknownConversation: Story = {
  args: { conversationId: 'nope' },
  play: async ({ args, canvas, userEvent }) => {
    await expect(await canvas.findByRole('heading', { name: 'Conversation not found' })).toBeVisible()

    const startNew = canvas.getByRole('link', { name: 'Start a new conversation' })
    await expect(startNew).toHaveAttribute('href', '/ask')

    await userEvent.click(startNew)

    await expect(args.onOpen.mock.calls).toEqual([[undefined, { replace: false }]])
    await expect(canvas.getByRole('textbox', { name: 'Message' })).toBeVisible()
  },
}

export const FailsToLoad: Story = {
  args: { conversationId: 'c1' },
  parameters: { assistant: { conversations: [policy], fails: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    const heading = await canvas.findByRole('heading', { name: "Couldn't load this conversation" })
    loaded.assistant.recover()

    // History failed to load too, and has a Retry of its own.
    await userEvent.click(within(heading.parentElement!).getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(messages(canvas)).toEqual(['search for policy', 'I found 5 documents for "policy".']))
  },
}
