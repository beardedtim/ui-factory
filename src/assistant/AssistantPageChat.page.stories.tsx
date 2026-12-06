import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import { AssistantPage } from './AssistantPage.page'
import type { FakeAssistantApi } from './fakeAssistantApi.logic'

const reply = 'I can search the documents for you. Try "search for policy".'

// The chat on the Assistant page, its real sessions talking to the fake Assistant API each story's
// `parameters.assistant` holds. A story pulls the fake's switches as `loaded.assistant`.
const meta = {
  component: AssistantPage,
  args: { onOpen: fn() },
  parameters: { layout: 'fullscreen', assistant: { reply } satisfies FakeAssistantApi },
} satisfies Meta<typeof AssistantPage>
export default meta

type Story = StoryObj<typeof meta>
type Canvas = Parameters<NonNullable<Story['play']>>[0]['canvas']

const chat = (canvas: Canvas) => within(canvas.getByRole('region', { name: 'Chat' }))
const messages = (canvas: Canvas) =>
  chat(canvas)
    .queryAllByRole('listitem')
    .map((message) => message.textContent)

export const AskingAQuestion: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(messages(canvas)).toEqual([])

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
  },
}

export const ThinkingUntilTheReplyArrives: Story = {
  parameters: { assistant: { reply, slow: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })
    await userEvent.type(box, 'hello{Enter}')

    await expect(await canvas.findByText('Assistant is thinking…')).toBeVisible()
    await expect(messages(canvas)).toEqual(['hello'])
    await userEvent.type(box, 'hi again')
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeEnabled()
    await expect(canvas.queryByRole('button', { name: 'Send' })).toBeNull()

    loaded.assistant.answer()

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(chat(canvas).getByRole('status')).toBeEmptyDOMElement()
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeEnabled()
  },
}

export const SendWithAnEmptyBox: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), '   {Enter}')

    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()
    await expect(messages(canvas)).toEqual([])
  },
}

export const SeveralQuestions: Story = {
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })
    await userEvent.type(box, 'hello{Enter}')
    await waitFor(() => expect(messages(canvas)).toHaveLength(2))

    await userEvent.type(box, 'hi again{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply, 'hi again', reply]))
  },
}

export const TextStreamsIn: Story = {
  parameters: { assistant: { reply, streams: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'I']))
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeVisible()

    loaded.assistant.answer()

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeVisible()
  },
}

export const StoppingAReply: Story = {
  parameters: { assistant: { reply, streams: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')
    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'I']))

    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))
    loaded.assistant.answer()

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'IStopped']))
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Stop' })).toBeNull()
  },
}

export const TheStreamDrops: Story = {
  parameters: { assistant: { reply, drops: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'IResponse interrupted']))
    await expect(canvas.queryByText('Something went wrong, try again')).toBeNull()

    loaded.assistant.recover()
    await userEvent.click(chat(canvas).getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(canvas.queryByText('Response interrupted')).toBeNull()
  },
}

// Nothing arrived: the request fails before any Event.
export const TheAssistantFails: Story = {
  parameters: { assistant: { reply, fails: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await expect(await canvas.findByText('Something went wrong, try again')).toBeVisible()
    await expect(messages(canvas)).toEqual(['hello'])
    await expect(canvas.queryByText('Response interrupted')).toBeNull()

    loaded.assistant.recover()
    await userEvent.click(chat(canvas).getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(canvas.queryByText('Something went wrong, try again')).toBeNull()
  },
}
