import { Box, Button, VisuallyHidden } from '@chakra-ui/react'
import { useId } from 'react'
import type { AssistantScreen } from './assistantScreen.logic'

// The button that expands or collapses the Workspace of the Assistant Screen. While the Workspace is collapsed and the
// assistant has an open Proposal, it shows a dot, so the Proposal is not missed.
export function AssistantWorkspaceToggle({
  proposal,
  expanded,
  onToggle,
}: Pick<AssistantScreen, 'proposal'> & { expanded: boolean; onToggle: () => void }) {
  const dot = useId()
  const showsDot = proposal !== undefined && !expanded
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={expanded}
        aria-describedby={showsDot ? dot : undefined}
        onClick={onToggle}
      >
        Workspace
        {showsDot && <Box as="span" aria-hidden width="2" height="2" borderRadius="full" bg="blue.solid" />}
      </Button>
      {showsDot && <VisuallyHidden id={dot}>The assistant proposes a change</VisuallyHidden>}
    </>
  )
}
