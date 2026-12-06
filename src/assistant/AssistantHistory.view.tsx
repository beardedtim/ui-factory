import { HStack, IconButton, Stack, Text } from '@chakra-ui/react'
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
      <HStack justify="space-between" gap="2">
        {expanded && (
          <Text
            fontSize="2xs"
            fontWeight="semibold"
            letterSpacing="0.15em"
            textTransform="uppercase"
            color="fg.subtle"
            paddingStart="2"
            aria-hidden="true"
          >
            Conversations
          </Text>
        )}
        <IconButton
          variant="ghost"
          size="sm"
          rounded="lg"
          color="fg.muted"
          aria-label="History"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M9 4v16" />
          </svg>
        </IconButton>
      </HStack>
      {expanded && (
        <>
          <InAppLink
            href={newHref}
            onFollow={() => open()}
            display="flex"
            alignItems="center"
            gap="2"
            paddingX="3"
            paddingY="2"
            rounded="lg"
            fontSize="sm"
            fontWeight="medium"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            bg="whiteAlpha.50"
            textDecoration="none"
            _hover={{ bg: 'whiteAlpha.100', borderColor: 'purple.500/60', textDecoration: 'none' }}
          >
            <Text as="span" color="purple.300" aria-hidden="true">
              +
            </Text>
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
