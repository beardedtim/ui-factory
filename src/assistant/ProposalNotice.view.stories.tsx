import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { ProposalNotice } from './ProposalNotice.view'

const meta = {
  component: ProposalNotice,
  args: { children: 'The assistant wants to change this search to "report"', onApply: fn(), onDismiss: fn() },
} satisfies Meta<typeof ProposalNotice>
export default meta

export const SaysWhatTheAssistantWants: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('The assistant wants to change this search to "report"')
    await expect(canvas.getByRole('button', { name: 'Apply' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Dismiss' })).toBeVisible()
  },
}

export const Apply: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Apply' }))

    await expect(args.onApply).toHaveBeenCalledOnce()
    await expect(args.onDismiss).not.toHaveBeenCalled()
  },
}

export const Dismiss: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }))

    await expect(args.onDismiss).toHaveBeenCalledOnce()
    await expect(args.onApply).not.toHaveBeenCalled()
  },
}
