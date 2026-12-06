import { Box, HStack, IconButton, Text, Textarea } from '@chakra-ui/react'
import { useState } from 'react'
import { accentGradient } from '../shell/Atlas.view'

// Where the user types a Question. Enter or Send sends it, unless it is empty or the box is busy; Shift+Enter starts
// a new line. While busy, Stop takes the place of Send.
export function MessageBox({
  busy,
  onSend,
  onStop,
}: {
  busy: boolean
  onSend: (question: string) => void
  onStop: () => void
}) {
  const [text, setText] = useState('')
  const canSend = !busy && text.trim() !== ''
  const send = () => {
    if (!canSend) return
    onSend(text)
    setText('')
  }
  return (
    <Box width="full" maxWidth="3xl" marginX="auto" paddingX="4" paddingBottom="4">
      <HStack
        as="form"
        align="end"
        gap="2"
        padding="2"
        rounded="2xl"
        bg="whiteAlpha.50"
        borderWidth="1px"
        borderColor="whiteAlpha.200"
        boxShadow="0 16px 48px -16px rgba(0, 0, 0, 0.8)"
        transition="all 0.2s"
        _focusWithin={{ borderColor: 'purple.400', boxShadow: '0 0 0 4px rgba(139, 92, 246, 0.2)' }}
        onSubmit={(event) => {
          event.preventDefault()
          send()
        }}
      >
        <Textarea
          aria-label="Message"
          placeholder="Ask Atlas anything…"
          autoresize
          rows={1}
          maxHeight="40"
          border="none"
          bg="transparent"
          paddingX="3"
          paddingY="2.5"
          fontSize="md"
          resize="none"
          _focusVisible={{ outline: 'none', boxShadow: 'none' }}
          _placeholder={{ color: 'fg.subtle' }}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey) return
            event.preventDefault()
            send()
          }}
        />
        {busy ? (
          <IconButton type="button" aria-label="Stop" rounded="xl" variant="subtle" onClick={onStop}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
            </svg>
          </IconButton>
        ) : (
          <IconButton
            type="submit"
            aria-label="Send"
            rounded="xl"
            disabled={!canSend}
            {...accentGradient}
            color="white"
            _disabled={{ opacity: 0.35, cursor: 'not-allowed' }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </IconButton>
        )}
      </HStack>
      <Text fontSize="xs" color="fg.subtle" textAlign="center" marginTop="2" aria-hidden="true">
        Enter to send · Shift + Enter for a new line
      </Text>
    </Box>
  )
}
