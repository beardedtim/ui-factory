import { Box, Button, HStack, Link, Spinner, Stack, Text } from '@chakra-ui/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remend, { isWithinCodeBlock, type RemendHandler } from 'remend'
import { AtlasMark } from '../shell/Atlas.view'
import type { Conversation, ReplyPart, Step, Thinking, Turn } from './assistant.logic'

// What marks a Reply that did not complete.
const marks: Partial<Record<Turn['status'], string>> = { stopped: 'Stopped', interrupted: 'Response interrupted' }

// A Conversation as chat messages, the user's Questions on the right and the assistant's Replies on the left, each
// Reply as far as it arrived, its text, Steps and Thinking in the order they came, marked if it was stopped or
// interrupted, the newest scrolled into view; then whether a Reply is awaited, or that no Reply came, with Retry, which
// an interrupted Reply offers too.
export function ChatMessages({ conversation, onRetry }: { conversation: Conversation; onRetry: () => void }) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [conversation])
  const last = conversation.at(-1)
  return (
    <Stack flex="1" minHeight="0" gap="2">
      {conversation.length === 0 && <Welcome />}
      <Stack
        asChild
        flex={conversation.length === 0 ? '0' : '1'}
        overflowY="auto"
        gap="6"
        listStyleType="none"
        paddingY={conversation.length === 0 ? '0' : '6'}
        // The messages keep to a readable column in the middle, while the scrollbar stays at the panel's edge.
        css={{ paddingInline: 'max(1rem, calc((100% - 46rem) / 2))' }}
      >
        <ol ref={list} aria-label="Messages">
          {conversation.flatMap(({ question, parts, status }, index) => [
            <Message key={`${index}-question`} from="user">
              {question}
            </Message>,
            (status === 'answered' || parts.length > 0 || marks[status]) && (
              <Message key={`${index}-reply`} from="assistant" mark={marks[status]}>
                <Timeline parts={parts} complete={status === 'answered'} replying={status === 'replying'} />
              </Message>
            ),
          ])}
        </ol>
      </Stack>
      <Box width="full" maxWidth="3xl" marginX="auto" paddingX="4">
        <HStack gap="2" color="fg.muted" fontSize="sm">
          {last?.status === 'waiting' && <Dots />}
          {/* Always there, so screen readers announce its text when the assistant starts thinking. */}
          <Text role="status">{last?.status === 'waiting' ? 'Assistant is thinking…' : ''}</Text>
        </HStack>
        {last?.status === 'failed' && (
          <HStack
            gap="4"
            justify="space-between"
            marginTop="2"
            paddingX="4"
            paddingY="3"
            rounded="xl"
            borderWidth="1px"
            borderColor="red.500/40"
            bg="red.500/10"
          >
            <Text color="red.200">Something went wrong, try again</Text>
            <RetryButton onRetry={onRetry} />
          </HStack>
        )}
        {/* An interrupted Reply says so itself, so only Retry shows here. */}
        {last?.status === 'interrupted' && <RetryButton onRetry={onRetry} />}
      </Box>
    </Stack>
  )
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <Button size="sm" variant="outline" rounded="full" onClick={onRetry}>
      Retry
    </Button>
  )
}

// What an empty Conversation shows: Atlas, waiting to be asked.
function Welcome() {
  return (
    <Stack flex="1" align="center" justify="center" textAlign="center" gap="3" paddingX="4">
      <Box
        display="inline-flex"
        padding="3"
        rounded="2xl"
        bg="whiteAlpha.50"
        borderWidth="1px"
        borderColor="whiteAlpha.100"
        boxShadow="0 0 48px -8px rgba(139, 92, 246, 0.55)"
      >
        <AtlasMark size="10" />
      </Box>
      <Text fontSize="3xl" fontWeight="bold" letterSpacing="-0.03em">
        How can I help?
      </Text>
      <Text color="fg.muted" maxWidth="md">
        Ask Atlas anything. What it opens for you along the way shows in the Workspace.
      </Text>
    </Stack>
  )
}

// Three dots that pulse in turn, while the assistant has not started its Reply.
function Dots() {
  return (
    <HStack gap="1" aria-hidden="true">
      {[0, 1, 2].map((dot) => (
        <Box
          key={dot}
          width="1.5"
          height="1.5"
          rounded="full"
          bg="purple.300"
          animation="pulse 1.2s ease-in-out infinite"
          style={{ animationDelay: `${dot * 0.2}s` }}
        />
      ))}
    </HStack>
  )
}

// A chat message: the user's on the right, kept as typed, in the accent; the assistant's on the left, beside Atlas's
// mark, on the canvas itself. A Reply that did not complete carries its mark below its text.
function Message({ from, mark, children }: { from: 'user' | 'assistant'; mark?: string; children: ReactNode }) {
  if (from === 'user')
    return (
      <Box
        as="li"
        alignSelf="flex-end"
        maxWidth="80%"
        minWidth="0"
        bgGradient="to-br"
        gradientFrom="purple.600"
        gradientTo="purple.800"
        color="white"
        borderRadius="2xl"
        borderBottomRightRadius="md"
        paddingX="4"
        paddingY="2.5"
        whiteSpace="pre-wrap"
        boxShadow="0 8px 24px -12px rgba(139, 92, 246, 0.8)"
      >
        {children}
      </Box>
    )
  return (
    <Box as="li" position="relative" alignSelf="flex-start" maxWidth="90%" minWidth="0" paddingStart="9" lineHeight="1.7">
      <Box as="span" position="absolute" insetStart="0" top="0.5">
        <AtlasMark size="6" />
      </Box>
      {children}
      {mark && (
        <Text fontSize="sm" color="fg.subtle" fontStyle="italic" marginTop="2">
          {mark}
        </Text>
      )}
    </Box>
  )
}

// A Reply's parts, each below the one before: its text, its Steps, and its Thinking. Only the last part may still be
// being written, and only while the Reply is arriving. Parts are only ever added at the end, so each keeps its place as
// its key.
function Timeline({ parts, complete, replying }: { parts: ReplyPart[]; complete: boolean; replying: boolean }) {
  const last = parts.length - 1
  return (
    <Stack gap="2">
      {parts.map((part, index) =>
        part.type === 'step' ? (
          <StepLine key={index} step={part} />
        ) : part.type === 'thinking' ? (
          <ThinkingPart key={index} thinking={part} streaming={replying && index === last} />
        ) : (
          <ReplyText key={index} text={part.text} complete={complete || index < last} />
        ),
      )}
    </Stack>
  )
}

// The assistant's Thinking, as plain text: "Thinking…" with a spinner, open, while it streams; "Thought" once the Reply
// moves on or ends, collapsed, and the user expands it to read it again.
function ThinkingPart({ thinking: { text }, streaming }: { thinking: Thinking; streaming: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const title = streaming ? 'Thinking…' : 'Thought'
  return (
    <Box role="group" aria-label={title} fontSize="sm" color="fg.muted">
      <HStack gap="2" minHeight="6">
        {streaming ? (
          <>
            <Spinner size="xs" color="purple.300" role="status" aria-label="Running" />
            <Text>{title}</Text>
          </>
        ) : (
          <Toggle title={title} expanded={expanded} onToggle={() => setExpanded(!expanded)} />
        )}
      </HStack>
      {(streaming || expanded) && (
        <Text whiteSpace="pre-wrap" marginTop="1" paddingInlineStart="3" borderInlineStartWidth="2px" borderColor="purple.500/40">
          {text}
        </Text>
      )}
    </Box>
  )
}

// The line the user clicks to expand or collapse a part of the Reply, with a chevron that says which it is.
function Toggle({ title, expanded, onToggle }: { title: string; expanded: boolean; onToggle: () => void }) {
  return (
    <Button
      variant="plain"
      size="sm"
      height="auto"
      padding="0"
      color="inherit"
      fontWeight="normal"
      whiteSpace="normal"
      textAlign="start"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {title}
      <Chevron expanded={expanded} />
    </Button>
  )
}

// A Step as one compact line, worded as the Assistant API sent it: a spinner while it runs, a cross if it failed. One
// that ended with what it found is collapsed, and the user expands it to see that, one line each, or that it found
// nothing.
function StepLine({ step: { title, detail, status } }: { step: Step }) {
  const [expanded, setExpanded] = useState(false)
  const failed = status === 'failed'
  return (
    <Box role="group" aria-label={title} fontSize="sm" color={failed ? 'fg.error' : 'fg.muted'}>
      <HStack gap="2" minHeight="6">
        {status === 'running' && <Spinner size="xs" color="purple.300" role="status" aria-label="Running" />}
        {failed && <Cross />}
        {detail ? (
          <Toggle title={title} expanded={expanded} onToggle={() => setExpanded(!expanded)} />
        ) : (
          <Text>{title}</Text>
        )}
      </HStack>
      {expanded &&
        detail &&
        (detail.length > 0 ? (
          <Box as="ul" aria-label={title} listStyleType="disc" paddingInlineStart="6" marginTop="1">
            {detail.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </Box>
        ) : (
          <Text marginTop="1" paddingInlineStart="6">
            Nothing found
          </Text>
        ))}
    </Box>
  )
}

// Points right while a part is collapsed, and down while it is expanded.
function Chevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      style={{ transform: expanded ? 'rotate(90deg)' : undefined, transition: 'transform 0.15s' }}
    >
      <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

// Marks a Step that failed.
function Cross() {
  return (
    <svg role="img" aria-label="Failed" width="12" height="12" viewBox="0 0 12 12">
      <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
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
    <Link href={href} target="_blank" rel="noopener noreferrer" color="purple.300" textDecoration="underline">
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
  '& code': { fontFamily: 'mono', fontSize: '0.9em', background: 'whiteAlpha.100', color: 'purple.200', borderRadius: 'sm', paddingX: '1' },
  '& pre': {
    background: 'blackAlpha.500',
    borderWidth: '1px',
    borderColor: 'whiteAlpha.100',
    borderRadius: 'lg',
    padding: '3',
    overflowX: 'auto',
  },
  '& pre code': { background: 'transparent', color: 'fg', padding: 0, fontSize: 'sm' },
  '& table': { borderCollapse: 'collapse', fontSize: 'sm' },
  '& th, & td': { borderWidth: '1px', borderColor: 'whiteAlpha.200', paddingX: '2', paddingY: '1', textAlign: 'start' },
  '& th': { background: 'whiteAlpha.100', fontWeight: 'semibold' },
}
