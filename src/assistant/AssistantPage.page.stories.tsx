import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { FoundDocument } from '../search/search.logic'
import type { ConversationRecord } from './assistant.logic'
import { AssistantPage } from './AssistantPage.page'
import type { FakeAssistantApi } from './fakeAssistantApi.logic'

// The whole of the Assistant, its real sessions talking to the fake Assistant API each story's `parameters.assistant`
// holds: here, how the page is laid out. The page stories beside this one walk through the chat, the Conversation at
// the address, History and the Workspace.
const meta = {
  component: AssistantPage,
  args: { onOpen: fn() },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AssistantPage>
export default meta

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const policy: ConversationRecord = { id: 'c1', title: 'search for policy', turns: [], workspace: undefined }

// The Assistant API with one Conversation, "search for policy", whose assistant opens Search for "policy" when asked
// "search for policy", and opens nothing for anything else.
const searchesForPolicy: FakeAssistantApi = {
  conversations: [policy],
  workspace: (question) =>
    question === 'search for policy'
      ? [{ type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query: 'policy', results: [leavePolicy] }]
      : [],
  edited: ({ query }) => ({ widget: 'search', query, results: query === 'policy' ? [leavePolicy] : [] }),
}

type Canvas = Parameters<NonNullable<StoryObj<typeof meta>['play']>>[0]['canvas']

const history = (canvas: Canvas) => within(canvas.getByRole('complementary', { name: 'History' }))
const workspace = (canvas: Canvas) => within(canvas.getByRole('region', { name: 'Workspace' }))

export const HistoryCollapsesToItsToggleAndOpensAgain: StoryObj<typeof meta> = {
  parameters: { assistant: searchesForPolicy },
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
  parameters: { assistant: searchesForPolicy },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-expanded', 'false')
    await expect(workspace(canvas).getByText('Nothing in the Workspace yet')).not.toBeVisible()
  },
}

export const TheWorkspaceOpensWhenTheAssistantOpensAWidget: StoryObj<typeof meta> = {
  parameters: { assistant: searchesForPolicy },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'search for policy{Enter}')

    await waitFor(() => expect(workspace(canvas).getByText('Leave Policy')).toBeVisible())
    await expect(workspace(canvas).getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(canvas.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-expanded', 'true')
  },
}

export const TheWorkspaceToggleCollapsesAndExpandsIt: StoryObj<typeof meta> = {
  parameters: { assistant: searchesForPolicy },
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
  parameters: { assistant: searchesForPolicy },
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
