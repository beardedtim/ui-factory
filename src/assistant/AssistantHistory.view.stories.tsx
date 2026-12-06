import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { AssistantHistory } from './AssistantHistory.view'

// One story per state of History, each on a literal history's Screen: following a link or the toggle says what was
// asked for, and changes nothing else. HistoryList's stories show renaming and deleting.
const meta = {
  component: AssistantHistory,
  args: {
    state: {
      kind: 'loaded',
      conversations: [
        { id: 'c2', title: 'search for report', href: '/ask/c2', current: false },
        { id: 'c1', title: 'search for policy', href: '/ask/c1', current: true },
      ],
    },
    newHref: '/ask',
    changeFailed: false,
    retry: fn(),
    open: fn(),
    rename: fn(),
    delete: fn(),
    expanded: true,
    onToggle: fn(),
  },
} satisfies Meta<typeof AssistantHistory>
export default meta

type Story = StoryObj<typeof meta>

export const TheHistoryList: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('button', { name: 'History' })).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByRole('link', { name: 'New conversation' })).toHaveAttribute('href', '/ask')
    await expect(canvas.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'search for report',
      'search for policy',
    ])
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(canvas.getByRole('link', { name: 'search for report' }))

    await expect(args.open).toHaveBeenLastCalledWith('c2')
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toHaveAttribute('aria-current', 'page')
  },
}

export const StartingANewConversation: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('link', { name: 'New conversation' }))

    await expect(args.open).toHaveBeenLastCalledWith()
  },
}

export const Collapsed: Story = {
  args: { expanded: false },
  play: async ({ args, canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'History' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByRole('link')).toBeNull()

    await userEvent.click(toggle)

    await expect(args.onToggle).toHaveBeenCalledOnce()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  },
}
