import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { AssistantChat } from './AssistantChat'
import { fakeAssistantApi } from '../fakes/assistantApi'
import { withAssistant } from './withAssistant'

const meta = { component: AssistantChat } satisfies Meta<typeof AssistantChat>
export default meta

const reply = 'I can search the documents for you. Try "search for policy".'

const messages = (canvas: { getAllByRole: (role: 'listitem') => HTMLElement[] }) =>
  canvas.getAllByRole('listitem').map((message) => message.textContent)

const answering = fakeAssistantApi({ reply })
export const AskingAQuestion: StoryObj<typeof meta> = {
  decorators: [withAssistant(answering)],
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
  },
}

const slow = fakeAssistantApi({ reply, slow: true })
export const ThinkingUntilTheReplyArrives: StoryObj<typeof meta> = {
  decorators: [withAssistant(slow)],
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })
    await userEvent.type(box, 'hello{Enter}')

    await expect(await canvas.findByText('Assistant is thinking…')).toBeVisible()
    await expect(messages(canvas)).toEqual(['hello'])
    await userEvent.type(box, 'hi again')
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeEnabled()
    await expect(canvas.queryByRole('button', { name: 'Send' })).toBeNull()

    slow.answer()

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeEnabled()
  },
}

export const SendWithAnEmptyBox: StoryObj<typeof meta> = {
  decorators: [withAssistant(fakeAssistantApi({ reply }))],
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()

    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), '   {Enter}')

    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()
    await expect(canvas.queryAllByRole('listitem')).toHaveLength(0)
  },
}

export const SeveralQuestions: StoryObj<typeof meta> = {
  decorators: [withAssistant(fakeAssistantApi({ reply }))],
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })
    await userEvent.type(box, 'hello{Enter}')
    await waitFor(() => expect(messages(canvas)).toHaveLength(2))

    await userEvent.type(box, 'hi again{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply, 'hi again', reply]))
  },
}

const streaming = fakeAssistantApi({ reply, streams: true })
export const TextStreamsIn: StoryObj<typeof meta> = {
  decorators: [withAssistant(streaming)],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'I']))
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeVisible()

    streaming.answer()

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeVisible()
  },
}

const stopping = fakeAssistantApi({ reply, streams: true })
export const StoppingAReply: StoryObj<typeof meta> = {
  decorators: [withAssistant(stopping)],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')
    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'I']))

    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))
    stopping.answer()

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'IStopped']))
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Stop' })).toBeNull()
  },
}

const dropping = fakeAssistantApi({ reply, drops: true })
export const TheStreamDrops: StoryObj<typeof meta> = {
  decorators: [withAssistant(dropping)],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', 'IResponse interrupted']))
    await expect(canvas.queryByText('Something went wrong, try again')).toBeNull()

    dropping.recover()
    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(canvas.queryByText('Response interrupted')).toBeNull()
  },
}

const failing = fakeAssistantApi({ reply, fails: true })
// Nothing arrived: the request fails before any Event.
export const TheAssistantFails: StoryObj<typeof meta> = {
  decorators: [withAssistant(failing)],
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')

    await expect(await canvas.findByText('Something went wrong, try again')).toBeVisible()
    await expect(messages(canvas)).toEqual(['hello'])
    await expect(canvas.queryByText('Response interrupted')).toBeNull()

    failing.recover()
    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(messages(canvas)).toEqual(['hello', reply]))
    await expect(canvas.queryByText('Something went wrong, try again')).toBeNull()
  },
}
