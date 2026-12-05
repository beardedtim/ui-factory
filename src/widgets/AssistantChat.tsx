import { Stack } from '@chakra-ui/react'
import { ChatMessages } from '../components/ChatMessages'
import { MessageBox } from '../components/MessageBox'
import { useAssistant } from '../hooks/useAssistant'

// The chat with the assistant: the Conversation of its Assistant session, its Reply shown as it arrives, and a box to
// ask the next Question, or to stop the Reply while it is pending.
export function AssistantChat() {
  const { conversation, ask, stop, retry } = useAssistant()
  const status = conversation.at(-1)?.status
  return (
    <Stack height="full" gap="4">
      <ChatMessages conversation={conversation} onRetry={retry} />
      <MessageBox busy={status === 'thinking' || status === 'replying'} onSend={ask} onStop={stop} />
    </Stack>
  )
}
