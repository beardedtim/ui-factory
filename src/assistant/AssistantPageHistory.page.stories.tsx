import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { ConversationRecord } from './assistant.logic'
import { AssistantPage } from './AssistantPage.page'
import type { FakeAssistantApi } from './fakeAssistantApi.logic'

const conversation = (id: string, title: string): ConversationRecord => ({ id, title, turns: [], workspace: undefined })
const report = conversation('c2', 'search for report')
const policy = conversation('c1', 'search for policy')

// History on the Assistant page, its real sessions talking to the fake Assistant API each story's
// `parameters.assistant` holds: here, one that keeps two Conversations, unless the story says otherwise. A story pulls
// the fake's switches as `loaded.assistant`.
const meta = {
  component: AssistantPage,
  args: { onOpen: fn() },
  parameters: { layout: 'fullscreen', assistant: { conversations: [report, policy] } satisfies FakeAssistantApi },
} satisfies Meta<typeof AssistantPage>
export default meta

type Story = StoryObj<typeof meta>
type Canvas = Parameters<NonNullable<Story['play']>>[0]['canvas']

const history = (canvas: Canvas) => within(canvas.getByRole('complementary', { name: 'History' }))
const titles = (canvas: Canvas) =>
  history(canvas)
    .getAllByRole('listitem')
    .map((item) => item.textContent)

// The confirmation dialog opens over the page, outside the story's canvas.
const page = within(document.body)

export const NoConversationsYet: Story = {
  parameters: { assistant: { conversations: [] } satisfies FakeAssistantApi },
  play: async ({ canvas }) => {
    await expect(await history(canvas).findByText('No conversations yet')).toBeVisible()
    await expect(history(canvas).getByRole('button', { name: 'History' })).toHaveAttribute('aria-expanded', 'true')
    await expect(history(canvas).getByRole('link', { name: 'New conversation' })).toHaveAttribute('href', '/ask')
  },
}

export const NewestFirstMarkingTheCurrentOne: Story = {
  args: { conversationId: 'c1' },
  play: async ({ canvas }) => {
    await waitFor(() => expect(titles(canvas)).toEqual(['search for report', 'search for policy']))
    await expect(history(canvas).getByRole('link', { name: 'search for policy' })).toHaveAttribute('aria-current', 'page')
    await expect(history(canvas).getByRole('link', { name: 'search for policy' })).toHaveAttribute('href', '/ask/c1')
    await expect(history(canvas).getByRole('link', { name: 'search for report' })).not.toHaveAttribute('aria-current')
  },
}

export const SwitchingConversations: Story = {
  args: { conversationId: 'c2' },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(await history(canvas).findByRole('link', { name: 'search for policy' }))

    await expect(args.onOpen.mock.calls).toEqual([['c1', { replace: false }]])
  },
}

export const NewConversation: Story = {
  args: { conversationId: 'c1' },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(history(canvas).getByRole('link', { name: 'New conversation' }))

    await expect(args.onOpen.mock.calls).toEqual([[undefined, { replace: false }]])
  },
}

export const HistoryFailsToLoad: Story = {
  parameters: { assistant: { conversations: [policy], fails: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    await expect(await history(canvas).findByText("Couldn't load conversations")).toBeVisible()
    loaded.assistant.recover()

    await userEvent.click(history(canvas).getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(titles(canvas)).toEqual(['search for policy']))
  },
}

export const Renaming: Story = {
  args: { conversationId: 'c2' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await history(canvas).findByRole('button', { name: 'Rename search for policy' }))
    const title = history(canvas).getByRole('textbox', { name: 'Conversation title' })
    await userEvent.clear(title)
    await userEvent.type(title, 'Policy review{Enter}')

    await waitFor(() => expect(titles(canvas)).toEqual(['search for report', 'Policy review']))
  },
}

export const AnEmptyName: Story = {
  args: { conversationId: 'c2' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await history(canvas).findByRole('button', { name: 'Rename search for policy' }))
    await userEvent.clear(history(canvas).getByRole('textbox', { name: 'Conversation title' }))
    await userEvent.keyboard('{Enter}')

    await expect(history(canvas).queryByRole('textbox')).toBeNull()
    await expect(titles(canvas)).toEqual(['search for report', 'search for policy'])
    await expect(history(canvas).queryByRole('alert')).toBeNull()
  },
}

export const DeletingAConversation: Story = {
  args: { conversationId: 'c2' },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(await history(canvas).findByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(titles(canvas)).toEqual(['search for report']))
    await expect(history(canvas).getByRole('link', { name: 'search for report' })).toHaveAttribute('aria-current', 'page')
    await expect(args.onOpen).not.toHaveBeenCalled()
  },
}

export const DeletingTheCurrentConversation: Story = {
  args: { conversationId: 'c1' },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(await history(canvas).findByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(titles(canvas)).toEqual(['search for report']))
    await expect(args.onOpen.mock.calls).toEqual([[undefined, { replace: true }]])
  },
}

export const RenameFails: Story = {
  args: { conversationId: 'c2' },
  parameters: { assistant: { changesFail: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await history(canvas).findByRole('button', { name: 'Rename search for policy' }))
    const title = history(canvas).getByRole('textbox', { name: 'Conversation title' })
    await userEvent.clear(title)
    await userEvent.type(title, 'Policy review{Enter}')

    await expect(await history(canvas).findByRole('alert')).toHaveTextContent("Couldn't save the change, try again")
    await expect(titles(canvas)).toEqual(['search for report', 'search for policy'])
  },
}

export const DeleteFails: Story = {
  args: { conversationId: 'c1' },
  parameters: { assistant: { changesFail: true } satisfies FakeAssistantApi },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(await history(canvas).findByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await expect(await history(canvas).findByRole('alert')).toHaveTextContent("Couldn't save the change, try again")
    await expect(titles(canvas)).toEqual(['search for report', 'search for policy'])
    await expect(args.onOpen).not.toHaveBeenCalled()
  },
}
