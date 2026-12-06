import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import type { WorkspaceScreen } from './assistantScreen.logic'
import { AssistantWorkspace } from './AssistantWorkspace.view'

// One story per state of the Workspace, each on a literal part of the Assistant Screen: searching, applying and
// dismissing say what was asked for, and change nothing else.
const meta = {
  component: AssistantWorkspace,
  args: { workspace: undefined, proposal: undefined, apply: fn(), dismiss: fn() },
} satisfies Meta<typeof AssistantWorkspace>
export default meta

type Story = StoryObj<typeof meta>

const leavePolicy = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

// What the user's typing in the Workspace's Search asks for.
const search = fn()

// Search, as the assistant opened it for "policy".
const policySearch: WorkspaceScreen = {
  widget: 'search',
  search: { state: { kind: 'results', query: 'policy', documents: [leavePolicy] }, search, retry: fn() },
  sent: 1,
  opened: 1,
}

export const AnEmptyWorkspace: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Nothing in the Workspace yet')).toBeVisible()
    await expect(canvas.queryByRole('searchbox')).toBeNull()
  },
}

export const AWorkspaceWithSearch: Story = {
  args: { workspace: policySearch },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('heading', { name: 'Search' })).toBeVisible()
    const box = canvas.getByRole('searchbox', { name: 'Search' })
    await expect(box).toHaveValue('policy')
    await expect(canvas.getByRole('listitem')).toHaveTextContent('Leave Policy')
    await expect(canvas.queryByRole('alert')).toBeNull()

    await userEvent.type(box, ' report')

    await expect(search).toHaveBeenLastCalledWith('policy report')
    await expect(canvas.getByRole('listitem')).toHaveTextContent('Leave Policy')
  },
}

export const AnOpenProposal: Story = {
  args: {
    workspace: policySearch,
    proposal: { id: 'w1', widget: 'search', query: 'report', results: [] },
  },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('The assistant wants to change this search to "report"')
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')

    await userEvent.click(canvas.getByRole('button', { name: 'Apply' }))
    await expect(args.apply).toHaveBeenCalledOnce()

    await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }))
    await expect(args.dismiss).toHaveBeenCalledOnce()
    await expect(canvas.getByRole('alert')).toBeVisible()
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
  },
}
