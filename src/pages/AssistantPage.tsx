import { Box, Flex, Heading, Splitter, Stack, useSplitter } from '@chakra-ui/react'
import { useState } from 'react'
import { AssistantChat } from '../widgets/AssistantChat'
import { AssistantConversation } from '../widgets/AssistantConversation'
import { AssistantHistory } from '../widgets/AssistantHistory'
import { AssistantWorkspace } from '../widgets/AssistantWorkspace'
import { AssistantWorkspaceToggle } from '../widgets/AssistantWorkspaceToggle'

// The Assistant: the History sidebar on the left, a fixed width that collapses to its toggle, then the Conversation at
// the address. Whether History is collapsed resets on reload.
export function AssistantPage() {
  const [historyOpen, setHistoryOpen] = useState(true)
  return (
    <Flex as="main" flex="1 1 0px" minHeight="0" overflow="hidden">
      <Stack
        as="aside"
        aria-label="History"
        width={historyOpen ? '64' : 'auto'}
        flexShrink="0"
        borderRightWidth="1px"
        padding={historyOpen ? '4' : '2'}
        overflowY="auto"
      >
        <AssistantHistory expanded={historyOpen} onToggle={() => setHistoryOpen((open) => !open)} />
      </Stack>
      <AssistantConversation>
        <ConversationPanels />
      </AssistantConversation>
    </Flex>
  )
}

// The chat and, beside it, the Workspace, which starts collapsed and expands when the assistant opens or changes its
// Widget; its toggle shows a dot while it is collapsed with a Proposal open. They start afresh for each Conversation, so
// panel sizes and whether the Workspace is collapsed reset when the user goes to another Conversation, or reloads.
function ConversationPanels() {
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
  return (
    <>
      <Splitter.RootProvider value={splitter} flex="1" minWidth="0">
        <Splitter.Panel id="chat" as="section" aria-label="Chat" padding="4">
          <Stack height="full" gap="4">
            <Heading as="h2" size="sm">
              Assistant
            </Heading>
            <Box flex="1" minHeight="0">
              <AssistantChat />
            </Box>
          </Stack>
        </Splitter.Panel>
        <Splitter.ResizeTrigger
          id="chat:workspace"
          aria-label="Resize the chat and the Workspace"
          hidden={!workspaceOpen}
        />
        <Splitter.Panel id="workspace" as="section" aria-label="Workspace" overflowY="auto">
          {/* Hidden rather than removed while collapsed, so it still hears the assistant open a Widget. */}
          <Box padding="4" hidden={!workspaceOpen}>
            <AssistantWorkspace onChange={openWorkspace} />
          </Box>
        </Splitter.Panel>
      </Splitter.RootProvider>
      <Box borderLeftWidth="1px" padding="2" flexShrink="0">
        <AssistantWorkspaceToggle
          expanded={workspaceOpen}
          onToggle={() => (workspaceOpen ? setSize([100, 0]) : openWorkspace())}
        />
      </Box>
    </>
  )
}
