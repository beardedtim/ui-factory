import { Heading, Stack, Text } from '@chakra-ui/react'
import { SearchView } from '../search/SearchView.view'
import type { AssistantScreen } from './assistantScreen.logic'
import { ProposalNotice } from './ProposalNotice.view'

// The Workspace of the Assistant Screen: the Widget the assistant opened, shown with the Widget's own view, which the
// user can change too, or that there is nothing in it yet. The assistant's open Proposal, if any, is pinned above the
// Widget, to apply or dismiss.
export function AssistantWorkspace({
  workspace,
  proposal,
  apply,
  dismiss,
}: Pick<AssistantScreen, 'workspace' | 'proposal' | 'apply' | 'dismiss'>) {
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
      {/* Afresh for each Widget sent, so its box shows the Query sent with it. */}
      <SearchView key={workspace.sent} {...workspace.search} />
    </Stack>
  )
}
