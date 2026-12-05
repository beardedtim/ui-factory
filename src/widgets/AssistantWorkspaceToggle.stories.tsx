import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import type { AssistantEvent } from '../core/assistant'
import { AssistantChat } from './AssistantChat'
import { AssistantWorkspaceToggle } from './AssistantWorkspaceToggle'
import { fakeAssistantApi } from '../fakes/assistantApi'
import { withAssistant } from './withAssistant'

// The toggle beside the chat, so a story can ask the assistant.
const meta = {
  component: AssistantWorkspaceToggle,
  args: { expanded: false, onToggle: fn() },
  render: (args) => (
    <>
      <AssistantChat />
      <AssistantWorkspaceToggle {...args} />
    </>
  ),
} satisfies Meta<typeof AssistantWorkspaceToggle>
export default meta

// An assistant that proposes Search for "report" to every Question, as if the user had changed the Workspace while it
// replied.
const proposing = () =>
  fakeAssistantApi({
    reply: 'Done.',
    workspace: (): AssistantEvent[] => [
      { type: 'workspace.proposal', id: 'w1', widget: 'search', query: 'report', results: [] },
    ],
  })

type Play = NonNullable<StoryObj<typeof meta>['play']>
const askForReport: Play = async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), 'search for report{Enter}')
  await waitFor(() => expect(canvas.getByText('Done.')).toBeVisible())
}

const proposalDescription = 'The assistant proposes a change'

export const NoProposal: StoryObj<typeof meta> = {
  decorators: [withAssistant(fakeAssistantApi({ reply: 'Done.' }))],
  play: async (context) => {
    await askForReport(context)

    const toggle = context.canvas.getByRole('button', { name: 'Workspace' })
    await expect(toggle).not.toHaveAccessibleDescription(proposalDescription)
  },
}

export const TheWorkspaceIsCollapsed: StoryObj<typeof meta> = {
  decorators: [withAssistant(proposing())],
  play: async (context) => {
    await askForReport(context)

    const toggle = context.canvas.getByRole('button', { name: 'Workspace' })
    await expect(toggle).toHaveAccessibleDescription(proposalDescription)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  },
}

export const TheWorkspaceIsExpanded: StoryObj<typeof meta> = {
  args: { expanded: true },
  decorators: [withAssistant(proposing())],
  play: async (context) => {
    await askForReport(context)

    const toggle = context.canvas.getByRole('button', { name: 'Workspace' })
    await expect(toggle).not.toHaveAccessibleDescription(proposalDescription)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  },
}

export const Toggles: StoryObj<typeof meta> = {
  decorators: [withAssistant(fakeAssistantApi({ reply: 'Done.' }))],
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Workspace' }))

    await expect(args.onToggle).toHaveBeenCalledOnce()
  },
}
