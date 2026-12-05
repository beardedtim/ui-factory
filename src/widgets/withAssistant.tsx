import type { Decorator } from '@storybook/react-vite'
import type { AssistantApi } from '../core/assistant'
import { AssistantSession } from '../hooks/useAssistant'
import { AssistantConversations } from '../hooks/useConversations'

// Storybook decorator: renders a widget story inside the Assistant's real Conversations, through the story's Assistant
// API, at the address of the Conversation with this id (none: a new one); going elsewhere calls `onOpen`.
export const withConversations =
  ({
    api,
    conversationId,
    onOpen = () => {},
  }: {
    api: AssistantApi
    conversationId?: string
    onOpen?: (conversationId: string | undefined, options: { replace: boolean }) => void
  }): Decorator =>
  (Story) => (
    <AssistantConversations api={api} conversationId={conversationId} onOpen={onOpen}>
      <Story />
    </AssistantConversations>
  )

// Storybook decorator: renders a widget story inside a real Assistant session that talks to the story's Assistant API.
export const withAssistant =
  ({ api }: { api: AssistantApi }): Decorator =>
  (Story) => (
    <AssistantSession ask={api.ask} editWorkspace={api.editWorkspace}>
      <Story />
    </AssistantSession>
  )
