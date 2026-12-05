import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { ConversationRecord } from '../core/assistant'
import { AssistantHistory } from './AssistantHistory'
import { fakeAssistantApi } from '../fakes/assistantApi'
import { withAddresses } from './withAddresses'
import { withConversations } from './withAssistant'

const meta = {
  component: AssistantHistory,
  args: { expanded: true, onToggle: fn() },
  decorators: [withAddresses],
} satisfies Meta<typeof AssistantHistory>
export default meta

const conversation = (id: string, title: string): ConversationRecord => ({ id, title, turns: [], workspace: undefined })
const report = conversation('c2', 'search for report')
const policy = conversation('c1', 'search for policy')

const titles = (canvas: { getAllByRole: (role: 'listitem') => HTMLElement[] }) =>
  canvas.getAllByRole('listitem').map((item) => item.textContent)

export const NoConversationsYet: StoryObj<typeof meta> = {
  decorators: [withConversations(fakeAssistantApi({}))],
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('No conversations yet')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'History' })).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByRole('link', { name: 'New conversation' })).toHaveAttribute('href', '/ask')
  },
}

export const NewestFirstMarkingTheCurrentOne: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...fakeAssistantApi({ conversations: [report, policy] }), conversationId: 'c1' })],
  play: async ({ canvas }) => {
    await waitFor(() => expect(titles(canvas)).toEqual(['search for report', 'search for policy']))
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toHaveAttribute('href', '/ask/c1')
    await expect(canvas.getByRole('link', { name: 'search for report' })).not.toHaveAttribute('aria-current')
  },
}

const switching = fn()
export const SwitchingConversations: StoryObj<typeof meta> = {
  decorators: [
    withConversations({
      ...fakeAssistantApi({ conversations: [report, policy] }),
      conversationId: 'c2',
      onOpen: switching,
    }),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('link', { name: 'search for policy' }))

    await expect(switching.mock.calls).toEqual([['c1', { replace: false }]])
  },
}

const startingNew = fn()
export const NewConversation: StoryObj<typeof meta> = {
  decorators: [
    withConversations({ ...fakeAssistantApi({ conversations: [policy] }), conversationId: 'c1', onOpen: startingNew }),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('link', { name: 'New conversation' }))

    await expect(startingNew.mock.calls).toEqual([[undefined, { replace: false }]])
  },
}

export const CollapsingHistory: StoryObj<typeof meta> = {
  args: { expanded: false },
  decorators: [withConversations(fakeAssistantApi({ conversations: [policy] }))],
  play: async ({ args, canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'History' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByRole('link')).toBeNull()

    await userEvent.click(toggle)

    await expect(args.onToggle).toHaveBeenCalledOnce()
  },
}

const failing = fakeAssistantApi({ conversations: [policy], fails: true })
export const HistoryFailsToLoad: StoryObj<typeof meta> = {
  decorators: [withConversations(failing)],
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText("Couldn't load conversations")).toBeVisible()
    failing.recover()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(titles(canvas)).toEqual(['search for policy']))
  },
}

// The confirmation dialog opens over the page, outside the story's canvas.
const page = within(document.body)

export const Renaming: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...fakeAssistantApi({ conversations: [report, policy] }), conversationId: 'c2' })],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Rename search for policy' }))
    const title = canvas.getByRole('textbox', { name: 'Conversation title' })
    await userEvent.clear(title)
    await userEvent.type(title, 'Policy review{Enter}')

    await waitFor(() => expect(titles(canvas)).toEqual(['search for report', 'Policy review']))
  },
}

export const AnEmptyName: StoryObj<typeof meta> = {
  decorators: [withConversations({ ...fakeAssistantApi({ conversations: [report, policy] }), conversationId: 'c2' })],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Rename search for policy' }))
    await userEvent.clear(canvas.getByRole('textbox', { name: 'Conversation title' }))
    await userEvent.keyboard('{Enter}')

    await expect(canvas.queryByRole('textbox')).toBeNull()
    await expect(titles(canvas)).toEqual(['search for report', 'search for policy'])
    await expect(canvas.queryByRole('alert')).toBeNull()
  },
}

const stayingIn = fn()
export const DeletingAConversation: StoryObj<typeof meta> = {
  decorators: [
    withConversations({
      ...fakeAssistantApi({ conversations: [report, policy] }),
      conversationId: 'c2',
      onOpen: stayingIn,
    }),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(titles(canvas)).toEqual(['search for report']))
    await expect(canvas.getByRole('link', { name: 'search for report' })).toHaveAttribute('aria-current', 'page')
    await expect(stayingIn).not.toHaveBeenCalled()
  },
}

const leaving = fn()
export const DeletingTheCurrentConversation: StoryObj<typeof meta> = {
  decorators: [
    withConversations({ ...fakeAssistantApi({ conversations: [report, policy] }), conversationId: 'c1', onOpen: leaving }),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(titles(canvas)).toEqual(['search for report']))
    await expect(leaving.mock.calls).toEqual([[undefined, { replace: true }]])
  },
}

export const RenameFails: StoryObj<typeof meta> = {
  decorators: [
    withConversations({ ...fakeAssistantApi({ conversations: [report, policy], changesFail: true }), conversationId: 'c2' }),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Rename search for policy' }))
    const title = canvas.getByRole('textbox', { name: 'Conversation title' })
    await userEvent.clear(title)
    await userEvent.type(title, 'Policy review{Enter}')

    await expect(await canvas.findByRole('alert')).toHaveTextContent("Couldn't save the change, try again")
    await expect(titles(canvas)).toEqual(['search for report', 'search for policy'])
  },
}

const stayingOnFailure = fn()
export const DeleteFails: StoryObj<typeof meta> = {
  decorators: [
    withConversations({
      ...fakeAssistantApi({ conversations: [report, policy], changesFail: true }),
      conversationId: 'c1',
      onOpen: stayingOnFailure,
    }),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await expect(await canvas.findByRole('alert')).toHaveTextContent("Couldn't save the change, try again")
    await expect(titles(canvas)).toEqual(['search for report', 'search for policy'])
    await expect(stayingOnFailure).not.toHaveBeenCalled()
  },
}
