import { Stack } from '@chakra-ui/react'
import type { AssistantScreen } from './assistantScreen.logic'
import { ChatMessages } from './ChatMessages.view'
import { MessageBox } from './MessageBox.view'

// The chat of the Assistant Screen: its Conversation, the Reply shown as far as it arrived, and a box to ask the next
// Question, or to stop the Reply while it is pending.
export function AssistantChat({
  conversation,
  ask,
  stop,
  retry,
}: Pick<AssistantScreen, 'conversation' | 'ask' | 'stop' | 'retry'>) {
  const status = conversation.at(-1)?.status
  return (
    <Stack height="full" gap="4">
      <ChatMessages conversation={conversation} onRetry={retry} />
      <MessageBox busy={status === 'waiting' || status === 'replying'} onSend={ask} onStop={stop} />
    </Stack>
  )
}
