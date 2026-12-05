import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'
import type { AssistantEvent, ConversationRecord } from '../core/assistant'
import type { Document } from '../search/search.logic'
import { fakeAssistantApi } from '../fakes/assistantApi'
import { withAddresses } from '../widgets/withAddresses'
import { withConversations } from '../widgets/withAssistant'
import { AssistantPage } from './AssistantPage'

const meta = {
  component: AssistantPage,
  parameters: { layout: 'fullscreen' },
  decorators: [withAddresses],
} satisfies Meta<typeof AssistantPage>
export default meta

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const policy: ConversationRecord = { id: 'c1', title: 'search for policy', turns: [], workspace: undefined }

// The Assistant API with one Conversation, "search for policy", whose assistant opens Search for "policy" when asked
// "search for policy", and opens nothing for anything else. A fresh one for each story, as it keeps what it is asked.
const assistantApi = () =>
  fakeAssistantApi({
    conversations: [policy],
    workspace: (question): AssistantEvent[] =>
      question === 'search for policy'
        ? [{ type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }]
        : [],
    found: (query) => (query === 'policy' ? [leavePolicy] : []),
  }).api

type Canvas = Parameters<NonNullable<StoryObj<typeof meta>['play']>>[0]['canvas']

const history = (canvas: Canvas) => within(canvas.getByRole('complementary', { name: 'History' }))
const workspace = (canvas: Canvas) => within(canvas.getByRole('region', { name: 'Workspace' }))

export const HistoryCollapsesToItsToggleAndOpensAgain: StoryObj<typeof meta> = {
  decorators: [withConversations({ api: assistantApi() })],
  play: async ({ canvas, userEvent }) => {
    const toggle = history(canvas).getByRole('button', { name: 'History' })
    await expect(await history(canvas).findByRole('link', { name: 'search for policy' })).toBeVisible()

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(history(canvas).queryByRole('link')).toBeNull()

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(await history(canvas).findByRole('link', { name: 'search for policy' })).toBeVisible()
  },
}

export const TheWorkspaceStartsCollapsed: StoryObj<typeof meta> = {
  decorators: [withConversations({ api: assistantApi() })],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-expanded', 'false')
    await expect(workspace(canvas).getByText('Nothing in the Workspace yet')).not.toBeVisible()
  },
}

export const TheWorkspaceOpensWhenTheAssistantOpensAWidget: StoryObj<typeof meta> = {
  decorators: [withConversations({ api: assistantApi() })],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'search for policy{Enter}')

    await waitFor(() => expect(workspace(canvas).getByText('Leave Policy')).toBeVisible())
    await expect(workspace(canvas).getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(canvas.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-expanded', 'true')
  },
}

export const TheWorkspaceToggleCollapsesAndExpandsIt: StoryObj<typeof meta> = {
  decorators: [withConversations({ api: assistantApi() })],
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'Workspace' })

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(workspace(canvas).getByText('Nothing in the Workspace yet')).toBeVisible()

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(workspace(canvas).getByText('Nothing in the Workspace yet')).not.toBeVisible()
  },
}

const bounds = (element: Element) => element.getBoundingClientRect()

export const TheLayout: StoryObj<typeof meta> = {
  decorators: [withConversations({ api: fakeAssistantApi().api })],
  play: async ({ canvas }) => {
    await expect(await history(canvas).findByText('No conversations yet')).toBeVisible()
    await expect(canvas.getByRole('textbox', { name: 'Message' })).toHaveValue('')
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()
    const toggle = canvas.getByRole('button', { name: 'Workspace' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const [historyBox, chatBox, toggleBox] = [
      canvas.getByRole('complementary', { name: 'History' }),
      canvas.getByRole('region', { name: 'Chat' }),
      toggle,
    ].map(bounds)
    await expect(historyBox.x).toBeLessThan(chatBox.x)
    await expect(chatBox.x).toBeLessThan(toggleBox.x)
  },
}

export const DraggingTheHandleResizesTheChatAndTheWorkspace: StoryObj<typeof meta> = {
  decorators: [withConversations({ api: assistantApi() })],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Workspace' }))
    const chat = canvas.getByRole('region', { name: 'Chat' })
    const workspaceRegion = canvas.getByRole('region', { name: 'Workspace' })
    await waitFor(() => expect(workspace(canvas).getByText('Nothing in the Workspace yet')).toBeVisible())
    const [chatBefore, workspaceBefore] = [chat, workspaceRegion].map(bounds)
    await expect(chatBefore.x).toBeLessThan(workspaceBefore.x)
    const handle = canvas.getByRole('separator', { name: 'Resize the chat and the Workspace' })
    const { x, y, width, height } = bounds(handle)
    const from = { clientX: x + width / 2, clientY: y + height / 2 }

    await userEvent.pointer([
      { keys: '[MouseLeft>]', target: handle, coords: from },
      { target: handle, coords: { ...from, clientX: from.clientX - 75 } },
      { target: handle, coords: { ...from, clientX: from.clientX - 150 } },
      { keys: '[/MouseLeft]', target: handle, coords: { ...from, clientX: from.clientX - 150 } },
    ])

    await waitFor(() => expect(bounds(chat).width).toBeLessThan(chatBefore.width - 100))
    await expect(bounds(workspaceRegion).width).toBeGreaterThan(workspaceBefore.width + 100)
  },
}
