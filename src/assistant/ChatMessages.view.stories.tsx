import { Box } from '@chakra-ui/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { ReplyPart, Step, Turn } from './assistant.logic'
import { ChatMessages } from './ChatMessages.view'

const meta = { component: ChatMessages, args: { onRetry: fn() } } satisfies Meta<typeof ChatMessages>
export default meta

// A part of a Reply that is text.
const said = (text: string): ReplyPart => ({ type: 'text', text })

const reply = 'I can search the documents for you. Try "search for policy".'
const hello: Turn = { question: 'hello', parts: [said(reply)], status: 'answered' }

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
  args: { conversation: [hello, { question: 'hi again', parts: [said(reply)], status: 'answered' }] },
  play: async ({ canvas }) => {
    const messages = canvas.getAllByRole('listitem').map((message) => message.textContent)
    await expect(messages).toEqual(['hello', reply, 'hi again', reply])
  },
}

export const SaysTheAssistantIsThinking: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', parts: [], status: 'waiting' }] },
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
  args: { conversation: [{ question: 'hello', parts: [], status: 'failed' }] },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getAllByRole('listitem').map((message) => message.textContent)).toEqual(['hello'])
    await expect(canvas.getByText('Something went wrong, try again')).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await expect(args.onRetry).toHaveBeenCalledOnce()
  },
}

export const TextStreamsIn: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', parts: [said('I can search ')], status: 'replying' }] },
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
  args: { conversation: [{ question: 'hello', parts: [said('I can search ')], status: 'stopped' }] },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(answer).toHaveTextContent('I can search')
    await expect(within(answer).getByText('Stopped')).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Retry' })).toBeNull()
  },
}

export const MarksAnInterruptedReplyAndOffersRetry: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'hello', parts: [said('I can search the documents for ')], status: 'interrupted' }] },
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
  parts: [said(reply)],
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
  args: { conversation: [{ question: 'show me formatting', parts: [said(formatting)], status: 'answered' }] },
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
    conversation: [{ question: 'link?', parts: [said('See [the help](https://commonmark.org/help/).')], status: 'answered' }],
  },
  play: async ({ canvas, userEvent }) => {
    const link = canvas.getByRole('link', { name: 'the help' })
    await expect(link).toHaveAttribute('href', 'https://commonmark.org/help/')
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    // The click reaches the browser, which opens the new tab, untouched by the app; the story stops it there, so no
    // tab opens while the stories run.
    let leftToTheBrowser = false
    const stopTheTab = (event: MouseEvent) => {
      leftToTheBrowser = !event.defaultPrevented
      event.preventDefault()
    }
    window.addEventListener('click', stopTheTab, { once: true })

    await userEvent.click(link)

    await expect(leftToTheBrowser).toBe(true)
  },
}

export const RawHtmlIsNotRun: StoryObj<typeof meta> = {
  args: {
    conversation: [
      { question: 'show me html', parts: [said('Here is some HTML: <b>bold</b><script>alert(1)</script>')], status: 'answered' },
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
      { question: 'show me formatting', parts: [said('# Formatting sample\n\nHere is **bold te')], status: 'replying' },
      { question: 'and a table', parts: [said('A table:\n\n| Element | Written as |\n| --- |')], status: 'replying' },
      { question: 'and a table under a line', parts: [said('A table:\n| Element | Written as |\n| --- |')], status: 'replying' },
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
        parts: [said('Here: ![a tracker](https://example.com/t.png) and [a script](javascript:alert(1)).')],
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
  args: { conversation: [{ question: '**not bold**', parts: [], status: 'waiting' }] },
  play: async ({ canvas }) => {
    const [question] = canvas.getAllByRole('listitem')
    await expect(question).toHaveTextContent('**not bold**')
    await expect(within(question).queryByRole('strong')).toBeNull()
  },
}

const searching: Step = { type: 'step', id: 's1', title: 'Searching for "policy"', status: 'running' }
const searched: Step = {
  type: 'step',
  id: 's1',
  title: 'Searched for "policy" · 5 documents',
  detail: ['Annual Leave Policy', 'Remote Working Policy', 'Expenses Policy', 'Travel Guidelines', 'Data Protection Policy'],
  status: 'done',
}

export const AStepShowsWithASpinnerWhileItRuns: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'research policy', parts: [said('Let me look that up.'), searching], status: 'replying' }] },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    const step = within(answer).getByRole('group', { name: 'Searching for "policy"' })
    await expect(step).toBeVisible()
    await expect(within(step).getByRole('status', { name: 'Running' })).toBeVisible()
  },
}

export const ADoneStepShowsWhatItDidWithoutASpinner: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'research policy', parts: [searched], status: 'replying' }] },
  play: async ({ canvas }) => {
    const step = canvas.getByRole('group', { name: 'Searched for "policy" · 5 documents' })
    await expect(within(step).queryByRole('status', { name: 'Running' })).toBeNull()
    await expect(within(step).getByRole('button', { name: 'Searched for "policy" · 5 documents' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await expect(within(step).queryByText('Annual Leave Policy')).toBeNull()
  },
}

export const StepsAndTextShowInTheOrderTheyCame: StoryObj<typeof meta> = {
  args: {
    conversation: [
      {
        question: 'research policy',
        parts: [
          said('Let me look that up.'),
          searched,
          { type: 'step', id: 's2', title: 'Read "Annual Leave Policy"', detail: ['How many days off.'], status: 'done' },
          said('I found **5 documents**.'),
        ],
        status: 'answered',
      },
    ],
  },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    const lookThatUp = within(answer).getByText('Let me look that up.')
    const search = within(answer).getByRole('group', { name: 'Searched for "policy" · 5 documents' })
    const read = within(answer).getByRole('group', { name: 'Read "Annual Leave Policy"' })
    const found = within(answer).getByText('5 documents')
    const top = (element: HTMLElement) => element.getBoundingClientRect().top
    await expect(top(search)).toBeGreaterThan(top(lookThatUp))
    await expect(top(read)).toBeGreaterThan(top(search))
    await expect(top(found)).toBeGreaterThan(top(read))
    await expect(found.tagName).toBe('STRONG')
  },
}

export const LookingInsideAStep: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'research policy', parts: [searched], status: 'answered' }] },
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'Searched for "policy" · 5 documents' })

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const found = canvas.getByRole('list', { name: 'Searched for "policy" · 5 documents' })
    await expect(within(found).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Annual Leave Policy',
      'Remote Working Policy',
      'Expenses Policy',
      'Travel Guidelines',
      'Data Protection Policy',
    ])

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByText('Annual Leave Policy')).toBeNull()
  },
}

export const AStepThatFoundNothingSaysSoInside: StoryObj<typeof meta> = {
  args: {
    conversation: [
      {
        question: 'research zzzz',
        parts: [{ type: 'step', id: 's1', title: 'Searched for "zzzz" · no documents', detail: [], status: 'done' }],
        status: 'answered',
      },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Searched for "zzzz" · no documents' }))

    await expect(canvas.getByText('Nothing found')).toBeVisible()
  },
}

export const AFailedStepIsMarkedFailed: StoryObj<typeof meta> = {
  args: {
    conversation: [
      {
        question: 'research policy',
        parts: [
          { type: 'step', id: 's1', title: 'Search for "policy" failed', status: 'failed' },
          said('I could not look up "policy".'),
        ],
        status: 'answered',
      },
    ],
  },
  play: async ({ canvas }) => {
    const step = canvas.getByRole('group', { name: 'Search for "policy" failed' })
    await expect(within(step).getByLabelText('Failed')).toBeVisible()
    await expect(within(step).queryByRole('status', { name: 'Running' })).toBeNull()
    await expect(within(step).queryByRole('button')).toBeNull()
  },
}

export const StoppedMidStepLeavesNoSpinner: StoryObj<typeof meta> = {
  args: {
    conversation: [
      {
        question: 'research policy',
        parts: [said('Let me look that up.'), { ...searching, status: 'unfinished' }],
        status: 'stopped',
      },
    ],
  },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(within(answer).getByRole('group', { name: 'Searching for "policy"' })).toBeVisible()
    await expect(within(answer).queryByRole('status', { name: 'Running' })).toBeNull()
    await expect(within(answer).getByText('Stopped')).toBeVisible()
  },
}

const thinking = (text: string): ReplyPart => ({ type: 'thinking', text })
const thoughts = 'The user wants me to think before I answer.'

export const AReplyWithoutThinkingOrStepsShowsOnlyItsText: StoryObj<typeof meta> = {
  args: { conversation: [hello] },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(answer).toHaveTextContent(reply)
    await expect(within(answer).queryAllByRole('group')).toEqual([])
  },
}

export const ThinkingStreamsOpenWithASpinner: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'think first', parts: [thinking(thoughts)], status: 'replying' }] },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    const part = within(answer).getByRole('group', { name: 'Thinking…' })
    await expect(within(part).getByRole('status', { name: 'Running' })).toBeVisible()
    await expect(within(part).getByText(thoughts)).toBeVisible()
  },
}

export const ThinkingCollapsesOnceTheReplyMovesOn: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'think first', parts: [thinking(thoughts), searching], status: 'replying' }] },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    const part = within(answer).getByRole('group', { name: 'Thought' })
    await expect(within(part).queryByRole('status', { name: 'Running' })).toBeNull()
    await expect(within(part).getByRole('button', { name: 'Thought' })).toHaveAttribute('aria-expanded', 'false')
    await expect(within(answer).queryByText(thoughts)).toBeNull()
  },
}

export const ThinkingCollapsesOnceTheReplyEnds: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'think first', parts: [thinking(thoughts)], status: 'answered' }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Thought' })).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByText(thoughts)).toBeNull()
  },
}

export const ReadingTheThinkingAfterwards: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'think first', parts: [thinking(thoughts), said('Done.')], status: 'answered' }] },
  play: async ({ canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'Thought' })

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByText(thoughts)).toBeVisible()

    await userEvent.click(toggle)

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByText(thoughts)).toBeNull()
  },
}

export const ThinkingShowsAsPlainText: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'think first', parts: [thinking('Is **this** a list?\n- no')], status: 'replying' }] },
  play: async ({ canvas }) => {
    const part = canvas.getByRole('group', { name: 'Thinking…' })
    await expect(within(part).getByText(/Is \*\*this\*\* a list\?\s+- no/)).toBeVisible()
    await expect(within(part).queryByRole('list')).toBeNull()
  },
}

export const ThinkingAnywhereInTheTimeline: StoryObj<typeof meta> = {
  args: {
    conversation: [
      {
        question: 'think first',
        parts: [thinking(thoughts), searched, said('I found 5.'), thinking('Which is closest?'), said('Annual Leave.')],
        status: 'answered',
      },
    ],
  },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    const [first, second] = within(answer).getAllByRole('group', { name: 'Thought' })
    const search = within(answer).getByRole('group', { name: 'Searched for "policy" · 5 documents' })
    const top = (element: HTMLElement) => element.getBoundingClientRect().top
    await expect(top(search)).toBeGreaterThan(top(first))
    await expect(top(within(answer).getByText('I found 5.'))).toBeGreaterThan(top(search))
    await expect(top(second)).toBeGreaterThan(top(within(answer).getByText('I found 5.')))
    await expect(top(within(answer).getByText('Annual Leave.'))).toBeGreaterThan(top(second))
  },
}

export const StoppedWhileThinking: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'think first', parts: [thinking(thoughts)], status: 'stopped' }] },
  play: async ({ canvas, userEvent }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(within(answer).getByText('Stopped')).toBeVisible()
    await expect(within(answer).queryByRole('status', { name: 'Running' })).toBeNull()

    await userEvent.click(within(answer).getByRole('button', { name: 'Thought' }))

    await expect(within(answer).getByText(thoughts)).toBeVisible()
  },
}

export const InterruptedWhileThinking: StoryObj<typeof meta> = {
  args: { conversation: [{ question: 'think first', parts: [thinking(thoughts)], status: 'interrupted' }] },
  play: async ({ canvas }) => {
    const [, answer] = canvas.getAllByRole('listitem')
    await expect(within(answer).getByText('Response interrupted')).toBeVisible()
    await expect(within(answer).queryByRole('status', { name: 'Running' })).toBeNull()
    await expect(within(answer).getByRole('button', { name: 'Thought' })).toHaveAttribute('aria-expanded', 'false')
  },
}
