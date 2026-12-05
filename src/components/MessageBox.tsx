import { Button, HStack, Textarea } from '@chakra-ui/react'
import { useState } from 'react'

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
    <HStack
      as="form"
      align="end"
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      <Textarea
        aria-label="Message"
        placeholder="Ask the assistant"
        autoresize
        maxHeight="40"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey) return
          event.preventDefault()
          send()
        }}
      />
      {busy ? (
        <Button type="button" onClick={onStop}>
          Stop
        </Button>
      ) : (
        <Button type="submit" disabled={!canSend}>
          Send
        </Button>
      )}
    </HStack>
  )
}
