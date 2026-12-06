import { Heading, Stack, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import type { AssistantScreen } from './assistantScreen.logic'
import { ProposalNotice } from './ProposalNotice.view'

// The Workspace of the Assistant Screen: under the heading its declaration gives it, the Widget the assistant opened,
// drawn by the Widget's own View (`children`), which the user can change too; or that there is nothing in it yet. The
// assistant's open Proposal, if any, is pinned above the Widget, to apply or dismiss.
export function AssistantWorkspace({
  workspace,
  proposal,
  apply,
  dismiss,
  children,
}: Pick<AssistantScreen, 'workspace' | 'proposal' | 'apply' | 'dismiss'> & { children?: ReactNode }) {
  if (!workspace) return <Text color="fg.muted">Nothing in the Workspace yet</Text>
  return (
    <Stack gap="4">
      <Heading as="h3" size="sm">
        {workspace.title}
      </Heading>
      {proposal !== undefined && (
        <ProposalNotice onApply={() => void apply()} onDismiss={dismiss}>
          {proposal}
        </ProposalNotice>
      )}
      {children}
    </Stack>
  )
}
