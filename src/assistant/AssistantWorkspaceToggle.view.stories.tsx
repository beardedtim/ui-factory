import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import type { Proposal } from './assistant.logic'
import { AssistantWorkspaceToggle } from './AssistantWorkspaceToggle.view'

// One story per state of the Workspace's toggle, each on literal props: clicking says so, and changes nothing else.
const meta = {
  component: AssistantWorkspaceToggle,
  args: { proposal: undefined, expanded: false, onToggle: fn() },
} satisfies Meta<typeof AssistantWorkspaceToggle>
export default meta

type Story = StoryObj<typeof meta>

const report: Proposal = { id: 'w1', widget: 'search', query: 'report', results: [] }
const proposalDescription = 'The assistant proposes a change'

export const NoProposal: Story = {
  play: async ({ args, canvas, userEvent }) => {
    const toggle = canvas.getByRole('button', { name: 'Workspace' })
    await expect(toggle).not.toHaveAccessibleDescription(proposalDescription)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle)

    await expect(args.onToggle).toHaveBeenCalledOnce()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  },
}

export const AProposalWhileTheWorkspaceIsCollapsed: Story = {
  args: { proposal: report },
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole('button', { name: 'Workspace' })
    await expect(toggle).toHaveAccessibleDescription(proposalDescription)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  },
}

export const AProposalWhileTheWorkspaceIsExpanded: Story = {
  args: { proposal: report, expanded: true },
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole('button', { name: 'Workspace' })
    await expect(toggle).not.toHaveAccessibleDescription(proposalDescription)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  },
}
