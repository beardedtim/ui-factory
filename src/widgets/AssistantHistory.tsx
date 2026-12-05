import { Button, Stack } from '@chakra-ui/react'
import { HistoryList } from '../components/HistoryList'
import { InAppLink } from '../shell/InAppLink.view'
import { useAddresses } from '../shell/outside.session'
import { useHistory } from '../hooks/useConversations'

// The Assistant's History: a toggle that expands or collapses it and, while it is expanded, a link to start a new
// Conversation and the user's Conversations, newest first, the one on screen marked current, each of which the user can
// rename or delete.
export function AssistantHistory({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const { state, current, retry, open, rename, remove, changeFailed } = useHistory()
  const { conversation: conversationHref } = useAddresses()
  return (
    <Stack gap="4" align="stretch">
      <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={onToggle}>
        History
      </Button>
      {expanded && (
        <>
          <InAppLink href={conversationHref()} onFollow={() => open(undefined)}>
            New conversation
          </InAppLink>
          <HistoryList
            state={
              state.kind === 'loaded'
                ? {
                    kind: 'loaded',
                    conversations: state.conversations.map(({ id, title }) => ({
                      id,
                      title,
                      href: conversationHref(id),
                      current: id === current,
                    })),
                  }
                : state
            }
            onOpen={open}
            onRetry={retry}
            onRename={(id, title) => void rename(id, title)}
            onDelete={(id) => void remove(id)}
            changeFailed={changeFailed}
          />
        </>
      )}
    </Stack>
  )
}
