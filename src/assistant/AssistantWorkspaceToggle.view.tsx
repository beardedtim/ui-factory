import { Box, Button, VisuallyHidden } from '@chakra-ui/react'
import { useId } from 'react'
import type { AssistantScreen } from './assistantScreen.logic'

// The button that expands or collapses the Workspace of the Assistant Screen. While the Workspace is collapsed and the
// assistant has an open Proposal, it shows a glowing dot, so the Proposal is not missed.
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
        variant="outline"
        size="sm"
        rounded="full"
        borderColor={expanded ? 'purple.500/60' : 'whiteAlpha.200'}
        bg={expanded ? 'purple.500/15' : 'transparent'}
        aria-expanded={expanded}
        aria-describedby={showsDot ? dot : undefined}
        onClick={onToggle}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M14 4v16" />
        </svg>
        Workspace
        {showsDot && (
          <Box
            as="span"
            aria-hidden
            width="2"
            height="2"
            borderRadius="full"
            bg="purple.400"
            boxShadow="0 0 8px 2px rgba(168, 85, 247, 0.8)"
          />
        )}
      </Button>
      {showsDot && <VisuallyHidden id={dot}>The assistant proposes a change</VisuallyHidden>}
    </>
  )
}
