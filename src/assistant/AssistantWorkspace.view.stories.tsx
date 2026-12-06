import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { SearchView } from '../search/SearchView.view'
import type { WorkspaceScreen } from './assistantScreen.logic'
import { AssistantWorkspace } from './AssistantWorkspace.view'

// One story per state of the Workspace, each on a literal part of the Assistant Screen, its Widget drawn by Search's
// View on a literal Search Screen: searching, applying and dismissing say what was asked for, and change nothing else.
const meta = {
  component: AssistantWorkspace,
  args: { workspace: undefined, proposal: undefined, apply: fn(), dismiss: fn() },
} satisfies Meta<typeof AssistantWorkspace>
export default meta

type Story = StoryObj<typeof meta>

const leavePolicy = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

// What the user's typing in the Workspace's Search asks for.
const search = fn()

// Search, as the assistant opened it for "policy", under the heading its declaration gives the Workspace.
const policySearch: WorkspaceScreen = {
  title: 'Search',
  state: { widget: 'search', query: 'policy', results: [leavePolicy] },
  edit: fn(),
  sent: 1,
  opened: 1,
}
const policySearchView = (
  <SearchView state={{ kind: 'results', query: 'policy', documents: [leavePolicy] }} search={search} retry={fn()} />
)

export const AnEmptyWorkspace: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Nothing in the Workspace yet')).toBeVisible()
    await expect(canvas.queryByRole('searchbox')).toBeNull()
  },
}

export const AWorkspaceWithSearch: Story = {
  args: { workspace: policySearch, children: policySearchView },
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
    children: policySearchView,
    proposal: 'The assistant wants to change this search to "report"',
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
