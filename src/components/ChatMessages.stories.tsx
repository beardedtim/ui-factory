import { Box } from '@chakra-ui/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { Turn } from '../core/assistant'
import { ChatMessages } from './ChatMessages'

const meta = { component: ChatMessages, args: { onRetry: fn() } } satisfies Meta<typeof ChatMessages>
export default meta

const reply = 'I can search the documents for you. Try "search for policy".'
const hello: Turn = { question: 'hello', reply, status: 'answered' }

export const ShowsQuestionsOnTheRightAndRepliesOnTheLeft: StoryObj<typeof meta> = {
  args: { conversation: [hello] },
  play: async ({ canvas }) => {
    const [question, answer] = canvas.getAllByRole('listitem')
    await expect(question).toHaveTextContent('hello')
    await expect(answer).toHaveTextContent(reply)
    const right = (element: HTMLElement) => element.getBoundingClientRect().right
    const left = (element: HTMLElement) => element.getBoundingClientRect().left
    await expect(right(question)).toBeGreaterThan(right(answer))
    await expect(left(question)).toBeGreaterThan(left(answer))
  },
}

export const ShowsEveryTurnInOrder: StoryObj<typeof meta> = {
  args: { conversation: [hello, { question: 'hi again', reply, status: 'answered' }] },
  play: async ({ canvas }) => {
    const messages = canvas.getAllByRole('listitem').map((message) => message.textContent)
    await expect(messages).toEqual(['hello', reply, 'hi again', reply])
  },
}

export const SaysTheAssistantIsThinking: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', reply: '', status: 'thinking' }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Assistant is thinking…')
    await expect(canvas.getAllByRole('listitem').map((message) => message.textContent)).toEqual(['hello'])
  },
}

export const SaysNothingWhenNoReplyIsPending: StoryObj<typeof meta> = {
  args: { conversation: [hello] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
    await expect(canvas.queryByRole('button', { name: 'Retry' })).toBeNull()
  },
}

export const SaysWhenTheAssistantFailedAndOffersRetry: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', reply: '', status: 'failed' }] },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getAllByRole('listitem').map((message) => message.textContent)).toEqual(['hello'])
    await expect(canvas.getByText('Something went wrong, try again')).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await expect(args.onRetry).toHaveBeenCalledOnce()
  },
}

export const TextStreamsIn: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', reply: 'I can search ', status: 'replying' }] },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('listitem').map((message) => message.textContent)).toEqual([
      'hello',
      'I can search',
    ])
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
    await expect(canvas.queryByRole('button', { name: 'Retry' })).toBeNull()
  },
}

export const MarksAStoppedReply: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', reply: 'I can search ', status: 'stopped' }] },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(answer).toHaveTextContent('I can search')
    await expect(within(answer).getByText('Stopped')).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Retry' })).toBeNull()
  },
}

export const MarksAnInterruptedReplyAndOffersRetry: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', reply: 'I can search the documents for ', status: 'interrupted' }] },
  play: async ({ args, canvas, userEvent }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(answer).toHaveTextContent('I can search the documents for')
    await expect(within(answer).getByText('Response interrupted')).toBeVisible()
    await expect(canvas.queryByText('Something went wrong, try again')).toBeNull()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await expect(args.onRetry).toHaveBeenCalledOnce()
  },
}

const many: Turn[] = Array.from({ length: 20 }, (_, index) => ({
  question: `question ${index + 1}`,
  reply,
  status: 'answered',
}))

export const ScrollsTheNewestIntoView: StoryObj<typeof meta> = {
  args: { conversation: many },
  decorators: [
    (Story) => (
      <Box height="300px" display="flex" flexDirection="column">
        <Story />
      </Box>
    ),
  ],
  play: async ({ canvas }) => {
    const list = canvas.getByRole('list', { name: 'Messages' })
    const newest = canvas.getAllByRole('listitem').at(-1)!
    await waitFor(() =>
      expect(newest.getBoundingClientRect().bottom).toBeLessThanOrEqual(list.getBoundingClientRect().bottom + 1),
    )
    await expect(newest.getBoundingClientRect().top).toBeGreaterThanOrEqual(list.getBoundingClientRect().top)
  },
}

const formatting = [
  '# Formatting sample',
  '',
  'Here is **bold text** and *italic text*, with `inline code`.',
  '',
  '- First bullet',
  '- Second bullet',
  '',
  '1. First step',
  '2. Second step',
  '',
  '```ts',
  "const greeting = 'hello'",
  '```',
  '',
  '| Element | Written as |',
  '| --- | --- |',
  '| Bold | Two asterisks |',
  '',
  'Read more in the [CommonMark help](https://commonmark.org/help/).',
].join('\n')

export const FormatsAReply: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'show me formatting', reply: formatting, status: 'answered' }] },
  play: async ({ canvas }) => {
    const answer = within(canvas.getAllByRole('listitem')[1])
    await expect(answer.getByRole('heading', { level: 1, name: 'Formatting sample' })).toBeVisible()
    await expect(answer.getByRole('strong')).toHaveTextContent('bold text')
    await expect(answer.getByRole('emphasis')).toHaveTextContent('italic text')
    const [bullets, steps] = answer.getAllByRole('list')
    await expect(bullets.tagName).toBe('UL')
    await expect(within(bullets).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'First bullet',
      'Second bullet',
    ])
    await expect(steps.tagName).toBe('OL')
    await expect(within(steps).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'First step',
      'Second step',
    ])
    const [inline, block] = answer.getAllByRole('code')
    await expect(inline).toHaveTextContent('inline code')
    await expect(block).toHaveTextContent("const greeting = 'hello'")
    await expect(block.closest('pre')).not.toBeNull()
    await expect(answer.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Element', 'Written as'])
    await expect(answer.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Bold', 'Two asterisks'])
    await expect(answer.getByRole('link', { name: 'CommonMark help' })).toHaveAttribute(
      'href',
      'https://commonmark.org/help/',
    )
    await expect(answer.queryByText(/\*|`|\||#/)).toBeNull()
  },
}

export const LinksOpenInANewTab: StoryObj<typeof meta> = {
  args: {
    conversation: [{ question: 'link?', reply: 'See [the help](https://commonmark.org/help/).', status: 'answered' }],
  },
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'the help' })
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  },
}

export const RawHtmlIsNotRun: StoryObj<typeof meta> = {
  args: {
    conversation: [
      { question: 'show me html', reply: 'Here is some HTML: <b>bold</b><script>alert(1)</script>', status: 'answered' },
    ],
  },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(answer).toHaveTextContent('Here is some HTML: <b>bold</b><script>alert(1)</script>')
    await expect(answer.querySelector('b, script')).toBeNull()
  },
}

// Part of a Reply, as it streams: the finished parts are formatted, and so is what is still being written.
export const FormatsAReplyWhileItStreams: StoryObj<typeof meta> = {
  args: {
    conversation: [
      { question: 'show me formatting', reply: '# Formatting sample\n\nHere is **bold te', status: 'replying' },
      { question: 'and a table', reply: 'A table:\n\n| Element | Written as |\n| --- |', status: 'replying' },
      { question: 'and a table under a line', reply: 'A table:\n| Element | Written as |\n| --- |', status: 'replying' },
    ],
  },
  play: async ({ canvas }) => {
    const [, bold, , table, , tableUnderALine] = canvas.getAllByRole('listitem')
    await expect(within(bold).getByRole('heading', { level: 1, name: 'Formatting sample' })).toBeVisible()
    await expect(within(bold).getByRole('strong')).toHaveTextContent('bold te')
    await expect(bold).not.toHaveTextContent('**')
    await expect(table).toHaveTextContent('A table:')
    await expect(table).not.toHaveTextContent('|')
    await expect(tableUnderALine).toHaveTextContent('A table:')
    await expect(tableUnderALine).not.toHaveTextContent('|')
  },
}

// A Reply loads nothing it points at, and runs no link: an image shows as its text, and a script link goes nowhere.
export const ImagesAndScriptLinksAreNotFollowed: StoryObj<typeof meta> = {
  args: {
    conversation: [
      {
        question: 'show me an image',
        reply: 'Here: ![a tracker](https://example.com/t.png) and [a script](javascript:alert(1)).',
        status: 'answered',
      },
    ],
  },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(answer).toHaveTextContent('Here: a tracker and a script.')
    await expect(answer.querySelector('img')).toBeNull()
    await expect(answer.querySelector('[href*="javascript"]')).toBeNull()
  },
}

export const TheUsersOwnMessagesShowAsTyped: StoryObj<typeof meta> = {
  args: { conversation: [{ question: '**not bold**', reply: '', status: 'thinking' }] },
  play: async ({ canvas }) => {
    const [question] = canvas.getAllByRole('listitem')
    await expect(question).toHaveTextContent('**not bold**')
    await expect(within(question).queryByRole('strong')).toBeNull()
  },
}
