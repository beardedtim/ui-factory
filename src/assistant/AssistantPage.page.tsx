import { Box, Flex, Heading, HStack, Splitter, Stack, useSplitter } from '@chakra-ui/react'
import { Fragment, useState } from 'react'
import type { ConversationEntry, ConversationRecord } from './assistant.logic'
import { AssistantChat } from './AssistantChat.view'
import { AssistantHistory } from './AssistantHistory.view'
import { AssistantWorkspace } from './AssistantWorkspace.view'
import { AssistantWorkspaceToggle } from './AssistantWorkspaceToggle.view'
import { ConversationUnavailable } from './ConversationUnavailable.view'
import { useAssistant, useShownWidget } from './useAssistant.session'
import { useConversations } from './useConversations.session'

// The Assistant page: the History sidebar on the left, a fixed width that collapses to its toggle, then the
// Conversation at the address, whose id is `conversationId` (none: a new Conversation), once it is open; until then
// that it is loading, not found, or failed to load. It tells `onOpen` where the user goes. Whether History is collapsed
// resets on reload.
export function AssistantPage(options: {
  conversationId?: string
  onOpen: (conversationId: string | undefined, options: { replace: boolean }) => void
}) {
  const { history, current } = useConversations(options)
  const [historyOpen, setHistoryOpen] = useState(true)
  return (
    <Flex as="main" flex="1 1 0px" minHeight="0" overflow="hidden">
      <Stack
        as="aside"
        aria-label="History"
        width={historyOpen ? '64' : 'auto'}
        flexShrink="0"
        borderRightWidth="1px"
        borderColor="whiteAlpha.100"
        bg="blackAlpha.400"
        padding={historyOpen ? '3' : '2'}
        overflowY="auto"
      >
        <AssistantHistory {...history} expanded={historyOpen} onToggle={() => setHistoryOpen((open) => !open)} />
      </Stack>
      {current.status === 'open' ? (
        <ConversationPanels key={current.number} from={current.from} onStart={current.onStart} />
      ) : (
        <Box flex="1" padding="4" overflowY="auto">
          <ConversationUnavailable
            status={current.status}
            newHref={history.newHref}
            onNew={() => history.open()}
            onRetry={current.retry}
          />
        </Box>
      )}
    </Flex>
  )
}

// One Conversation's Assistant session: the chat and, beside it, the Workspace, which starts collapsed and expands when
// the assistant opens or changes its Widget; its toggle shows a dot while it is collapsed with a Proposal open. The
// Widget is drawn as its declaration says, by its own Session and View, afresh each time it is sent. They
// start afresh for each Conversation, so panel sizes and whether the Workspace is collapsed reset when the user goes to
// another Conversation, or reloads.
function ConversationPanels(conversation: {
  from: ConversationRecord | undefined
  onStart: (conversation: ConversationEntry) => void
}) {
  const assistant = useAssistant(conversation)
  const { workspace } = assistant
  const show = useShownWidget(workspace?.state.widget)
  // The panels' sizes are kept here rather than in the splitter, so the Workspace can expand as soon as a Conversation
  // opens with a Widget in it, before the splitter has started.
  const [size, setSize] = useState([100, 0])
  const splitter = useSplitter({
    panels: [
      { id: 'chat', minSize: 30 },
      { id: 'workspace', minSize: 20, collapsible: true, collapsedSize: 0 },
    ],
    size,
    onResize: (details) => setSize(details.size),
  })
  const workspaceOpen = size[1] > 0
  const openWorkspace = () => {
    if (!workspaceOpen) setSize([60, 40])
  }
  // The Workspace expands each time the assistant opens or changes its Widget, but not when the user changes it.
  const opened = workspace?.opened ?? 0
  const [expandedFor, setExpandedFor] = useState(0)
  if (opened !== expandedFor) {
    setExpandedFor(opened)
    openWorkspace()
  }
  return (
    <Splitter.RootProvider value={splitter} flex="1" minWidth="0">
        <Splitter.Panel id="chat" as="section" aria-label="Chat">
          <Stack height="full" gap="0">
            <HStack
              justify="space-between"
              gap="4"
              paddingX="5"
              paddingY="3"
              borderBottomWidth="1px"
              borderColor="whiteAlpha.100"
            >
              <Heading as="h2" fontSize="sm" fontWeight="semibold" color="fg.muted">
                Assistant
              </Heading>
              <AssistantWorkspaceToggle
                proposal={assistant.proposal}
                expanded={workspaceOpen}
                onToggle={() => (workspaceOpen ? setSize([100, 0]) : openWorkspace())}
              />
            </HStack>
            <Box flex="1" minHeight="0">
              <AssistantChat {...assistant} />
            </Box>
          </Stack>
        </Splitter.Panel>
        <Splitter.ResizeTrigger
          id="chat:workspace"
          aria-label="Resize the chat and the Workspace"
          hidden={!workspaceOpen}
        />
        <Splitter.Panel
          id="workspace"
          as="section"
          aria-label="Workspace"
          overflowY="auto"
          bg="blackAlpha.400"
          borderStartWidth={workspaceOpen ? '1px' : '0'}
          borderColor="whiteAlpha.100"
        >
          {/* Hidden rather than removed while collapsed, as the panel keeps its place beside the chat. */}
          <Box padding="6" hidden={!workspaceOpen}>
            <AssistantWorkspace {...assistant}>
              {workspace && show && <Fragment key={workspace.sent}>{show(workspace)}</Fragment>}
            </AssistantWorkspace>
          </Box>
        </Splitter.Panel>
      </Splitter.RootProvider>
  )
}
