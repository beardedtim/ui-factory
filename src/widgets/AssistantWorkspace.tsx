import { Heading, Stack, Text } from '@chakra-ui/react'
import { useEffect, useEffectEvent } from 'react'
import { ProposalNotice } from '../components/ProposalNotice'
import { useAssistant, WorkspaceSearchSession } from '../hooks/useAssistant'
import { SearchView } from '../search/SearchView.view'

// The Workspace of its Assistant session: the Widget the assistant opened, which the user can change too, or that
// there is nothing in it yet. The assistant's open Proposal, if any, is pinned above the Widget, to apply or dismiss.
// Calls `onChange` each time the assistant opens or changes the Widget, but not when the user changes it.
export function AssistantWorkspace({ onChange }: { onChange: () => void }) {
  const { workspace, proposal, apply, dismiss } = useAssistant()
  const changed = useEffectEvent(onChange)
  useEffect(() => {
    if (workspace) changed()
  }, [workspace])
  if (!workspace) return <Text color="fg.muted">Nothing in the Workspace yet</Text>
  return (
    <Stack gap="4">
      <Heading as="h3" size="sm">
        Search
      </Heading>
      {proposal && (
        <ProposalNotice onApply={() => void apply()} onDismiss={dismiss}>
          The assistant wants to change this search to &quot;{proposal.query}&quot;
        </ProposalNotice>
      )}
      <WorkspaceSearchSession>{(screen) => <SearchView {...screen} />}</WorkspaceSearchSession>
    </Stack>
  )
}
