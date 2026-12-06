import { Button, Stack } from '@chakra-ui/react'
import { InAppLink } from '../shell/InAppLink.view'
import type { HistoryScreen } from './assistantScreen.logic'
import { HistoryList } from './HistoryList.view'

// The history's Screen: a toggle that expands or collapses it and, while it is expanded, a link to start a new
// Conversation and the user's Conversations, newest first, the one on screen marked current, each of which the user can
// rename or delete.
export function AssistantHistory({
  state,
  newHref,
  changeFailed,
  retry,
  open,
  rename,
  delete: remove,
  expanded,
  onToggle,
}: HistoryScreen & { expanded: boolean; onToggle: () => void }) {
  return (
    <Stack gap="4" align="stretch">
      <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={onToggle}>
        History
      </Button>
      {expanded && (
        <>
          <InAppLink href={newHref} onFollow={() => open()}>
            New conversation
          </InAppLink>
          <HistoryList
            state={state}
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
