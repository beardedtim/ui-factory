import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { MessageBox } from './MessageBox.view'

const meta = { component: MessageBox, args: { onSend: fn(), onStop: fn(), busy: false } } satisfies Meta<typeof MessageBox>
export default meta

export const SendsWhatIsTypedOnEnter: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })

    await userEvent.type(box, 'hello{Enter}')

    await expect(args.onSend.mock.calls).toEqual([['hello']])
    await expect(box).toHaveValue('')
  },
}

export const SendsWhatIsTypedOnSend: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'hello')

    await userEvent.click(canvas.getByRole('button', { name: 'Send' }))

    await expect(args.onSend.mock.calls).toEqual([['hello']])
  },
}

export const SendIsDisabledWithAnEmptyBox: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()

    await userEvent.type(box, '   ')
    await expect(canvas.getByRole('button', { name: 'Send' })).toBeDisabled()
    await userEvent.type(box, '{Enter}')

    await expect(args.onSend).not.toHaveBeenCalled()
  },
}

export const EnterSendsNothingWhileBusy: StoryObj<typeof meta> = {
  args: { busy: true },
  play: async ({ args, canvas, userEvent }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })

    await userEvent.type(box, 'hi again{Enter}')

    await expect(args.onSend).not.toHaveBeenCalled()
    await expect(box).toHaveValue('hi again')
  },
}

export const ShowsStopInPlaceOfSendWhileBusy: StoryObj<typeof meta> = {
  args: { busy: true },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.queryByRole('button', { name: 'Send' })).toBeNull()

    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))

    await expect(args.onStop).toHaveBeenCalledOnce()
    await expect(args.onSend).not.toHaveBeenCalled()
  },
}

export const ShiftEnterStartsANewLine: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    const box = canvas.getByRole('textbox', { name: 'Message' })

    await userEvent.type(box, 'one{Shift>}{Enter}{/Shift}two')

    await expect(box).toHaveValue('one\ntwo')
    await expect(args.onSend).not.toHaveBeenCalled()
  },
}
