import { Box, Button, Dialog, HStack, IconButton, Input, Portal, Stack, Text } from '@chakra-ui/react'
import { useState, type KeyboardEvent } from 'react'
import { InAppLink } from '../shell/InAppLink.view'

// One Conversation in History: its title, its address, and whether it is the one on screen.
export type HistoryLink = { id: string; title: string; href: string; current: boolean }

// The user's Conversations as links, in the order given, the one on screen marked current; or that they are loading,
// that there are none yet, or that they failed to load, with Retry. Following a link calls `onOpen` with its id.
// Each Conversation can be renamed in place, Enter calling `onRename` with the title typed and Esc cancelling, and
// deleted, `onDelete` being called once the user confirms it. `changeFailed` says the last rename or delete failed.
export function HistoryList({
  state,
  onOpen,
  onRetry,
  onRename,
  onDelete,
  changeFailed,
}: {
  state: { kind: 'loading' } | { kind: 'failed' } | { kind: 'loaded'; conversations: HistoryLink[] }
  onOpen: (id: string) => void
  onRetry: () => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  changeFailed: boolean
}) {
  // The Conversation being renamed, or just renamed with Enter or Esc, so its Rename button gets the focus back; and
  // the one the user is asked to confirm deleting.
  const [renaming, setRenaming] = useState<{ id: string; editing: boolean }>()
  const [deleting, setDeleting] = useState<HistoryLink>()
  if (state.kind === 'loading') return <Text color="fg.muted">Loading conversations…</Text>
  if (state.kind === 'failed')
    return (
      <Stack gap="2" align="start">
        <Text>Couldn&apos;t load conversations</Text>
        <Button size="sm" onClick={onRetry}>
          Retry
        </Button>
      </Stack>
    )
  return (
    <Stack gap="2">
      {changeFailed && (
        <Text role="alert" color="fg.error" fontSize="sm">
          Couldn&apos;t save the change, try again
        </Text>
      )}
      {state.conversations.length === 0 ? (
        <Text color="fg.muted">No conversations yet</Text>
      ) : (
        <Stack asChild gap="1" listStyleType="none">
          <ul aria-label="Conversations">
            {state.conversations.map((conversation) => (
              <Box as="li" key={conversation.id}>
                {renaming?.id === conversation.id && renaming.editing ? (
                  <TitleInput
                    title={conversation.title}
                    onSave={(title) => {
                      setRenaming({ id: conversation.id, editing: false })
                      onRename(conversation.id, title)
                    }}
                    onCancel={() => setRenaming({ id: conversation.id, editing: false })}
                    onLeave={() => setRenaming(undefined)}
                  />
                ) : (
                  <ConversationLink
                    conversation={conversation}
                    onOpen={() => onOpen(conversation.id)}
                    focusRename={renaming?.id === conversation.id}
                    onRename={() => setRenaming({ id: conversation.id, editing: true })}
                    onDelete={() => setDeleting(conversation)}
                  />
                )}
              </Box>
            ))}
          </ul>
        </Stack>
      )}
      <ConfirmDelete
        open={deleting !== undefined}
        onConfirm={() => {
          setDeleting(undefined)
          if (deleting) onDelete(deleting.id)
        }}
        onCancel={() => setDeleting(undefined)}
      />
    </Stack>
  )
}

// A Conversation's link, with buttons to rename and delete it; `focusRename` focuses the Rename button as it shows.
function ConversationLink({
  conversation: { title, href, current },
  focusRename,
  onOpen,
  onRename,
  onDelete,
}: {
  conversation: HistoryLink
  focusRename: boolean
  onOpen: () => void
  onRename: () => void
  onDelete: () => void
}) {
  return (
    <HStack gap="0" borderRadius="md" background={current ? 'bg.emphasized' : undefined}>
      <InAppLink
        href={href}
        aria-current={current ? 'page' : undefined}
        onFollow={onOpen}
        display="block"
        flex="1"
        minWidth="0"
        truncate
        paddingX="2"
        paddingY="1"
        fontWeight={current ? 'semibold' : undefined}
      >
        {title}
      </InAppLink>
      <IconButton size="2xs" variant="ghost" aria-label={`Rename ${title}`} autoFocus={focusRename} onClick={onRename}>
        <PencilIcon />
      </IconButton>
      <IconButton size="2xs" variant="ghost" aria-label={`Delete ${title}`} onClick={onDelete}>
        <TrashIcon />
      </IconButton>
    </HStack>
  )
}

// The title being edited in place: Enter saves what is typed, Esc cancels, and leaving the field cancels too, letting
// the focus go where the user took it.
function TitleInput({
  title,
  onSave,
  onCancel,
  onLeave,
}: {
  title: string
  onSave: (title: string) => void
  onCancel: () => void
  onLeave: () => void
}) {
  // The key goes no further, so it does not press the Rename button that takes the focus back.
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return
    event.preventDefault()
    if (event.key === 'Enter') onSave(event.currentTarget.value)
    else onCancel()
  }
  return (
    <Input
      size="sm"
      aria-label="Conversation title"
      defaultValue={title}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={keys}
      onBlur={onLeave}
    />
  )
}

// Asks "Delete this conversation?", with Delete and Cancel.
function ConfirmDelete({ open, onConfirm, onCancel }: { open: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog.Root role="alertdialog" open={open} onOpenChange={(details) => !details.open && onCancel()}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Delete this conversation?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text>Its messages and Workspace will be gone for good.</Text>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <Button colorPalette="red" onClick={onConfirm}>
                Delete
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

const PencilIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
)

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
  </svg>
)
