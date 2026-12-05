import { Box, Button, HStack, Link, Stack, Text } from '@chakra-ui/react'
import { useEffect, useRef, type ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remend, { isWithinCodeBlock, type RemendHandler } from 'remend'
import type { Conversation, Turn } from '../core/assistant'

// What marks a Reply that did not complete.
const marks: Partial<Record<Turn['status'], string>> = { stopped: 'Stopped', interrupted: 'Response interrupted' }

// A Conversation as chat messages, the user's Questions on the right and the assistant's Replies on the left, each
// Reply as far as it arrived, marked if it was stopped or interrupted, the newest scrolled into view; then whether the
// assistant is thinking, or that no Reply came, with Retry, which an interrupted Reply offers too.
export function ChatMessages({ conversation, onRetry }: { conversation: Conversation; onRetry: () => void }) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [conversation])
  const last = conversation.at(-1)
  return (
    <Stack flex="1" minHeight="0" gap="2">
      <Stack asChild flex="1" overflowY="auto" gap="3" listStyleType="none">
        <ol ref={list} aria-label="Messages">
          {conversation.flatMap(({ question, reply, status }, index) => [
            <Message key={`${index}-question`} from="user">
              {question}
            </Message>,
            (status === 'answered' || reply !== '' || marks[status]) && (
              <Message key={`${index}-reply`} from="assistant" mark={marks[status]}>
                <ReplyText text={reply} complete={status === 'answered'} />
              </Message>
            ),
          ])}
        </ol>
      </Stack>
      {/* Always there, so screen readers announce its text when the assistant starts thinking. */}
      <Text role="status" color="fg.muted">
        {last?.status === 'thinking' ? 'Assistant is thinking…' : ''}
      </Text>
      {(last?.status === 'failed' || last?.status === 'interrupted') && (
        <HStack gap="4">
          {last.status === 'failed' && <Text>Something went wrong, try again</Text>}
          <Button onClick={onRetry}>Retry</Button>
        </HStack>
      )}
    </Stack>
  )
}

// A chat message: the user's on the right, kept as typed, the assistant's on the left. A Reply that did not complete
// carries its mark below its text.
function Message({ from, mark, children }: { from: 'user' | 'assistant'; mark?: string; children: ReactNode }) {
  const user = from === 'user'
  return (
    <Box
      as="li"
      alignSelf={user ? 'flex-end' : 'flex-start'}
      maxWidth="80%"
      minWidth="0"
      background={user ? 'blue.subtle' : 'bg.muted'}
      borderRadius="lg"
      paddingX="4"
      paddingY="2"
      whiteSpace={user ? 'pre-wrap' : undefined}
    >
      {children}
      {mark && (
        <Text fontSize="sm" color="fg.muted" fontStyle="italic">
          {mark}
        </Text>
      )}
    </Box>
  )
}

// A Reply's text, as GitHub-flavoured markdown: headings, bold and italic, lists, links, inline and block code, and
// tables. Raw HTML shows as text and never runs. Links open in a new tab. Images show as their text, and load nothing.
// A Reply still being written is formatted as far as it arrived: what is not finished yet is completed, an unclosed
// `**bold` shows bold and a link shows its text until its address arrives, and a table shows once its header is.
function ReplyText({ text, complete }: { text: string; complete: boolean }) {
  return (
    <Box css={replyStyles}>
      <Markdown remarkPlugins={[remarkGfm]} components={replyComponents}>
        {complete ? text : remend(text, { katex: false, linkMode: 'text-only', handlers: [tableHeaderInWaiting] })}
      </Markdown>
    </Box>
  )
}

// A table's header row until the row under it that makes it a table has arrived: until then it would show as text,
// pipes and all, so it waits. It is the last or second-last line, starts with a pipe, and the line above it does not
// (a row under a row belongs to a table already showing).
const tableHeaderInWaiting: RemendHandler = {
  name: 'tableHeaderInWaiting',
  handle: (text: string) => {
    const header = /(?:^|\n)(?<!(?:^|\n)\|[^\n]*\n)\|[^\n]*(?:\n[^\n]*)?$/.exec(text)
    return header && !isWithinCodeBlock(text, header.index) ? text.slice(0, header.index) : text
  },
}

const replyComponents: Components = {
  a: ({ href, children }) => (
    <Link href={href} target="_blank" rel="noopener noreferrer" color="blue.fg" textDecoration="underline">
      {children}
    </Link>
  ),
  // Shows an image as its text: loading it would send a request to wherever the Reply points.
  img: ({ alt }) => alt,
  // Scrolls sideways in its bubble when it is too wide for it.
  table: ({ children }) => (
    <Box overflowX="auto">
      <table>{children}</table>
    </Box>
  ),
}

// The Reply's elements, styled to sit in its chat bubble.
const replyStyles = {
  '& > * + *': { marginTop: '2' },
  '& > * + :is(h1, h2, h3, h4, h5, h6)': { marginTop: '4' },
  '& h1, & h2, & h3, & h4, & h5, & h6': { fontWeight: 'semibold', lineHeight: 'short' },
  '& h1': { fontSize: 'xl' },
  '& h2': { fontSize: 'lg' },
  '& h3, & h4, & h5, & h6': { fontSize: 'md' },
  '& ul, & ol': { paddingInlineStart: '6' },
  '& ul': { listStyleType: 'disc' },
  '& ol': { listStyleType: 'decimal' },
  '& li + li': { marginTop: '1' },
  '& code': { fontFamily: 'mono', fontSize: '0.9em', background: 'bg.emphasized', borderRadius: 'sm', paddingX: '1' },
  '& pre': {
    background: 'bg.panel',
    borderWidth: '1px',
    borderColor: 'border',
    borderRadius: 'md',
    padding: '3',
    overflowX: 'auto',
  },
  '& pre code': { background: 'transparent', padding: 0, fontSize: 'sm' },
  '& table': { borderCollapse: 'collapse', fontSize: 'sm' },
  '& th, & td': { borderWidth: '1px', borderColor: 'border', paddingX: '2', paddingY: '1', textAlign: 'start' },
  '& th': { background: 'bg.emphasized', fontWeight: 'semibold' },
}
