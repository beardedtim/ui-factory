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
  if (!workspace)
    return (
      <Stack align="center" justify="center" textAlign="center" gap="2" paddingY="16" color="fg.subtle">
        <Text fontSize="2xl" aria-hidden="true">
          ✦
        </Text>
        <Text>Nothing in the Workspace yet</Text>
        <Text fontSize="sm" maxWidth="2xs">
          What Atlas opens for you shows here, for you to use too.
        </Text>
      </Stack>
    )
  return (
    <Stack gap="5">
      <Stack gap="1">
        <Text
          fontSize="2xs"
          fontWeight="semibold"
          letterSpacing="0.15em"
          textTransform="uppercase"
          color="purple.300"
          aria-hidden="true"
        >
          Workspace
        </Text>
        <Heading as="h3" fontSize="xl" fontWeight="semibold" letterSpacing="-0.02em">
          {workspace.title}
        </Heading>
      </Stack>
      {proposal !== undefined && (
        <ProposalNotice onApply={() => void apply()} onDismiss={dismiss}>
          {proposal}
        </ProposalNotice>
      )}
      {children}
    </Stack>
  )
}
