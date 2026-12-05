import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { AssistantEvent } from '../core/assistant'
import type { Document } from '../search/search.logic'
import { AssistantChat } from './AssistantChat'
import { AssistantWorkspace } from './AssistantWorkspace'
import { fakeAssistantApi } from '../fakes/assistantApi'
import { withAssistant } from './withAssistant'

// The Workspace beside the chat, so a story can ask the assistant.
const meta = {
  component: AssistantWorkspace,
  render: (args) => (
    <>
      <section aria-label="Chat">
        <AssistantChat />
      </section>
      <section aria-label="Workspace">
        <AssistantWorkspace {...args} />
      </section>
    </>
  ),
} satisfies Meta<typeof AssistantWorkspace>
export default meta

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const salesReport: Document = { id: '2', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }
const auditPlan: Document = { id: '3', title: 'Audit Plan', type: 'Plan', snippet: 'What we check this year.' }

// The documents each Query finds in these stories.
const results: Record<string, Document[]> = {
  policy: [leavePolicy],
  report: [salesReport],
  audit: [auditPlan],
  budget: [],
  zzzz: [],
}

// An assistant that opens Search for "search for X", and sends an Event for a Widget the UI does not have for
// anything else. The user's own searches in the Widget find the same documents.
const searchingAssistant = ({ editsFail = false } = {}) =>
  fakeAssistantApi({
    reply: 'Done.',
    workspace: (question): AssistantEvent[] => {
      const query = question.replace('search for ', '')
      if (query in results)
        return [{ type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query, results: results[query] }]
      return [{ type: 'workspace.update', widget: 'chart', series: [1, 2] } as unknown as AssistantEvent]
    },
    found: (query) => results[query] ?? [],
    editsFail,
  })
const searching = searchingAssistant()

type Canvas = Parameters<NonNullable<StoryObj<typeof meta>['play']>>[0]['canvas']
type UserEvent = Parameters<NonNullable<StoryObj<typeof meta>['play']>>[0]['userEvent']

const workspace = (canvas: Canvas) => within(canvas.getByRole('region', { name: 'Workspace' }))

async function ask(canvas: Canvas, userEvent: UserEvent, question: string) {
  const replies = canvas.queryAllByText('Done.').length
  await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), `${question}{Enter}`)
  await waitFor(() => expect(canvas.getAllByText('Done.')).toHaveLength(replies + 1))
}

export const NothingInTheWorkspaceYet: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ args, canvas }) => {
    await expect(workspace(canvas).getByText('Nothing in the Workspace yet')).toBeVisible()
    await expect(args.onChange).not.toHaveBeenCalled()
  },
}

export const TheAssistantOpensSearch: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ args, canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')

    const search = workspace(canvas)
    await expect(search.getByRole('heading', { name: 'Search' })).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    const [leave] = search.getAllByRole('listitem')
    await expect(leave).toHaveTextContent('Leave Policy')
    await expect(leave).toHaveTextContent('Policy')
    await expect(leave).toHaveTextContent('How to book time off.')
    await expect(search.queryByText('Nothing in the Workspace yet')).toBeNull()
    await expect(args.onChange).toHaveBeenCalledTimes(1)
  },
}

export const TheAssistantChangesTheSearch: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ args, canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')

    await ask(canvas, userEvent, 'search for report')

    const search = workspace(canvas)
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(search.getByText('Sales Report')).toBeVisible()
    await expect(search.queryByText('Leave Policy')).toBeNull()
    await expect(search.getAllByRole('searchbox')).toHaveLength(1)
    await expect(search.queryByRole('alert')).toBeNull()
    await expect(args.onChange).toHaveBeenCalledTimes(2)
  },
}

export const NoMatches: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for zzzz')

    const search = workspace(canvas)
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('zzzz')
    await expect(search.getByText('No results for "zzzz"')).toBeVisible()
    await expect(search.queryAllByRole('listitem')).toHaveLength(0)
  },
}

export const AnEventForAnUnknownWidget: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ args, canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')

    await ask(canvas, userEvent, 'show a chart')

    const search = workspace(canvas)
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(search.getByText('Leave Policy')).toBeVisible()
    await expect(args.onChange).toHaveBeenCalledTimes(1)
  },
}

export const TypingInTheWorkspaceSearch: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ args, canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)
    const box = search.getByRole('searchbox', { name: 'Search' })

    await userEvent.clear(box)
    await userEvent.type(box, 'report')

    await expect(await search.findByText('Sales Report')).toBeVisible()
    await expect(search.queryByText('Leave Policy')).toBeNull()
    await expect(box).toHaveValue('report')
    await expect(canvas.getAllByText('Done.')).toHaveLength(1)
    await expect(args.onChange).toHaveBeenCalledTimes(1)
  },
}

export const ClearingTheBox: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)

    await userEvent.clear(search.getByRole('searchbox', { name: 'Search' }))

    await expect(await search.findByText('Search the documents')).toBeVisible()
    await expect(search.queryByText('Leave Policy')).toBeNull()
  },
}

const failingEdits = searchingAssistant({ editsFail: true })

export const TheUsersSearchFails: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(failingEdits)],
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)
    const box = search.getByRole('searchbox', { name: 'Search' })
    await userEvent.clear(box)
    await userEvent.type(box, 'report')

    await expect(await search.findByText('Search failed, try again')).toBeVisible()
    failingEdits.recover()
    await userEvent.click(search.getByRole('button', { name: 'Retry' }))

    await expect(await search.findByText('Sales Report')).toBeVisible()
    await expect(search.queryByText('Search failed, try again')).toBeNull()
  },
}

export const TheWorkspaceSurvivesTheUsersEdit: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(searching)],
  play: async ({ args, canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)
    await userEvent.clear(search.getByRole('searchbox', { name: 'Search' }))
    await userEvent.type(search.getByRole('searchbox', { name: 'Search' }), 'report')
    await expect(await search.findByText('Sales Report')).toBeVisible()

    await ask(canvas, userEvent, 'search for policy')

    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(search.getByText('Leave Policy')).toBeVisible()
    await expect(search.queryByText('Sales Report')).toBeNull()
    await expect(args.onChange).toHaveBeenCalledTimes(2)
  },
}

// An assistant that opens Search for "search for policy", and, as if the user had changed the Workspace while it
// replied, proposes Search for any other "search for X". The user's own searches find the same documents.
const proposingAssistant = () =>
  fakeAssistantApi({
    reply: 'Done.',
    workspace: (question): AssistantEvent[] => {
      const query = question.replace('search for ', '')
      if (query === 'policy')
        return [{ type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query, results: results[query] }]
      if (query in results)
        return [{ type: 'workspace.proposal', id: 'w1', widget: 'search', query, results: results[query] }]
      return []
    },
    found: (query) => results[query] ?? [],
  })

// Search shows "policy", the user changed it to "audit", and the assistant proposes "report".
async function proposingReport(canvas: Canvas, userEvent: UserEvent) {
  await ask(canvas, userEvent, 'search for policy')
  const search = workspace(canvas)
  await userEvent.clear(search.getByRole('searchbox', { name: 'Search' }))
  await userEvent.type(search.getByRole('searchbox', { name: 'Search' }), 'audit')
  await expect(await search.findByText('Audit Plan')).toBeVisible()
  await ask(canvas, userEvent, 'search for report')
  return search
}

export const TheUserEditsDuringTheReply: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(proposingAssistant())],
  play: async ({ args, canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await expect(search.getByRole('alert')).toHaveTextContent('The assistant wants to change this search to "report"')
    await expect(search.getByRole('button', { name: 'Apply' })).toBeVisible()
    await expect(search.getByRole('button', { name: 'Dismiss' })).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('audit')
    await expect(search.getByText('Audit Plan')).toBeVisible()
    await expect(search.queryByText('Sales Report')).toBeNull()
    await expect(args.onChange).toHaveBeenCalledTimes(1)
  },
}

export const Apply: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(proposingAssistant())],
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await userEvent.click(search.getByRole('button', { name: 'Apply' }))

    await expect(await search.findByText('Sales Report')).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(search.queryByText('Audit Plan')).toBeNull()
    await expect(search.queryByRole('alert')).toBeNull()
  },
}

export const Dismiss: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(proposingAssistant())],
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await userEvent.click(search.getByRole('button', { name: 'Dismiss' }))

    await expect(search.queryByRole('alert')).toBeNull()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('audit')
    await expect(search.getByText('Audit Plan')).toBeVisible()
  },
}

export const ANewerProposal: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(proposingAssistant())],
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await ask(canvas, userEvent, 'search for budget')

    await expect(search.getByRole('alert')).toHaveTextContent('The assistant wants to change this search to "budget"')
    await expect(search.getAllByRole('alert')).toHaveLength(1)
  },
}

export const ANewQuestionClearsTheNotice: StoryObj<typeof meta> = {
  args: { onChange: fn() },
  decorators: [withAssistant(proposingAssistant())],
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await ask(canvas, userEvent, 'hello')

    await expect(search.queryByRole('alert')).toBeNull()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('audit')
  },
}
