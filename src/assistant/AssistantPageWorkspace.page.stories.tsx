import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { Document } from '../documents/document.logic'
import type { FakeDocuments } from '../documents/fakeReadDocument.logic'
import type { FoundDocument } from '../search/search.logic'
import type { AssistantEvent, ConversationRecord } from './assistant.logic'
import { AssistantPage } from './AssistantPage.page'
import type { FakeAssistantApi } from './fakeAssistantApi.logic'

const leavePolicy: FoundDocument = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }
const salesReport: FoundDocument = { id: '2', title: 'Sales Report', type: 'Report', snippet: 'Sales by region.' }
const auditPlan: FoundDocument = { id: '3', title: 'Audit Plan', type: 'Plan', snippet: 'What we check this year.' }

// The documents each Query finds in these stories.
const results: Record<string, FoundDocument[]> = {
  policy: [leavePolicy],
  report: [salesReport],
  audit: [auditPlan],
  budget: [],
  zzzz: [],
}

// What the Assistant API makes of the user's Edit of Search: the Query, with the documents it finds; or, for opening a
// document or going back to the results, the search it holds, the document open in it by its id.
const edited: FakeAssistantApi['edited'] = ({ query, document }, kept) =>
  typeof query === 'string'
    ? { widget: 'search', query, results: results[query] ?? [] }
    : { widget: 'search', query: kept.query, results: kept.results, ...(typeof document === 'string' && { document: { id: document } }) }

// An assistant that opens Search for "search for X", and sends an Event for a Widget the app does not have for
// anything else. The user's own searches in the Widget find the same documents.
const searching: FakeAssistantApi = {
  workspace: (question) => {
    const query = question.replace('search for ', '')
    if (query in results)
      return [{ type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query, results: results[query] }]
    return [{ type: 'workspace.update', widget: 'chart', series: [1, 2] } as unknown as AssistantEvent]
  },
  edited,
}

// An assistant that opens Search for "search for policy", and, as if the user had changed the Workspace while it
// replied, proposes Search for any other "search for X". The user's own searches find the same documents.
const proposing: FakeAssistantApi = {
  workspace: (question) => {
    const query = question.replace('search for ', '')
    if (query === 'policy')
      return [{ type: 'workspace.update', id: 'w1', version: 1, widget: 'search', query, results: results[query] }]
    if (query in results)
      return [{ type: 'workspace.proposal', id: 'w1', widget: 'search', query, results: results[query] }]
    return []
  },
  edited,
}

// The Workspace on the Assistant page, its real sessions talking to the fake Assistant API each story's
// `parameters.assistant` holds: here, the searching assistant, unless the story says otherwise. A story pulls the
// fake's switches as `loaded.assistant`.
const meta = {
  component: AssistantPage,
  args: { onOpen: fn() },
  parameters: { layout: 'fullscreen', assistant: searching },
} satisfies Meta<typeof AssistantPage>
export default meta

type Story = StoryObj<typeof meta>
type Canvas = Parameters<NonNullable<Story['play']>>[0]['canvas']
type UserEvent = Parameters<NonNullable<Story['play']>>[0]['userEvent']

const workspace = (canvas: Canvas) => within(canvas.getByRole('region', { name: 'Workspace' }))
const toggle = (canvas: Canvas) => canvas.getByRole('button', { name: 'Workspace' })

async function ask(canvas: Canvas, userEvent: UserEvent, question: string) {
  const replies = canvas.queryAllByText('Done.').length
  await userEvent.type(canvas.getByRole('textbox', { name: 'Message' }), `${question}{Enter}`)
  await waitFor(() => expect(canvas.getAllByText('Done.')).toHaveLength(replies + 1))
}

export const TheAssistantOpensSearch: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'false')

    await ask(canvas, userEvent, 'search for policy')

    const search = workspace(canvas)
    await expect(await search.findByRole('heading', { name: 'Search' })).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    const [leave] = search.getAllByRole('listitem')
    await expect(leave).toHaveTextContent('Leave Policy')
    await expect(leave).toHaveTextContent('Policy')
    await expect(leave).toHaveTextContent('How to book time off.')
    await expect(search.queryByText('Nothing in the Workspace yet')).toBeNull()
    await expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'true')
  },
}

export const TheAssistantChangesTheSearch: Story = {
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    await waitFor(() => expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'true'))
    await userEvent.click(toggle(canvas))

    await ask(canvas, userEvent, 'search for report')

    const search = workspace(canvas)
    await expect(await search.findByText('Sales Report')).toBeVisible()
    await expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'true')
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(search.queryByText('Leave Policy')).toBeNull()
    await expect(search.getAllByRole('searchbox')).toHaveLength(1)
    await expect(search.queryByRole('alert')).toBeNull()
  },
}

export const NoMatches: Story = {
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for zzzz')

    const search = workspace(canvas)
    await expect(await search.findByText('No results for "zzzz"')).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('zzzz')
    await expect(search.queryAllByRole('listitem')).toHaveLength(0)
  },
}

export const AnEventForAnUnknownWidget: Story = {
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    await waitFor(() => expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'true'))
    await userEvent.click(toggle(canvas))

    await ask(canvas, userEvent, 'show a chart')

    await expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle(canvas))
    const search = workspace(canvas)
    await expect(await search.findByText('Leave Policy')).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
  },
}

export const TypingInTheWorkspaceSearch: Story = {
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)
    const box = await search.findByRole('searchbox', { name: 'Search' })

    await userEvent.clear(box)
    await userEvent.type(box, 'report')

    await expect(await search.findByText('Sales Report')).toBeVisible()
    await expect(search.queryByText('Leave Policy')).toBeNull()
    await expect(box).toHaveValue('report')
    await expect(canvas.getAllByText('Done.')).toHaveLength(1)
  },
}

export const ClearingTheBox: Story = {
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)

    await userEvent.clear(await search.findByRole('searchbox', { name: 'Search' }))

    await expect(await search.findByText('Search the documents')).toBeVisible()
    await expect(search.queryByText('Leave Policy')).toBeNull()
  },
}

export const TheUsersSearchFails: Story = {
  parameters: { assistant: { editsFail: true } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent, loaded }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)
    const box = await search.findByRole('searchbox', { name: 'Search' })
    await userEvent.clear(box)
    await userEvent.type(box, 'report')

    await expect(await search.findByText('Search failed, try again')).toBeVisible()
    loaded.assistant.recover()
    await userEvent.click(search.getByRole('button', { name: 'Retry' }))

    await expect(await search.findByText('Sales Report')).toBeVisible()
    await expect(search.queryByText('Search failed, try again')).toBeNull()
  },
}

export const TheWorkspaceSurvivesTheUsersEdit: Story = {
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for policy')
    const search = workspace(canvas)
    const box = await search.findByRole('searchbox', { name: 'Search' })
    await userEvent.clear(box)
    await userEvent.type(box, 'report')
    await expect(await search.findByText('Sales Report')).toBeVisible()

    await ask(canvas, userEvent, 'search for policy')

    await expect(await search.findByText('Leave Policy')).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(search.queryByText('Sales Report')).toBeNull()
  },
}

// Search shows "policy", the user changed it to "audit", and the assistant proposes "report".
async function proposingReport(canvas: Canvas, userEvent: UserEvent) {
  await ask(canvas, userEvent, 'search for policy')
  const search = workspace(canvas)
  const box = await search.findByRole('searchbox', { name: 'Search' })
  await userEvent.clear(box)
  await userEvent.type(box, 'audit')
  await expect(await search.findByText('Audit Plan')).toBeVisible()
  await ask(canvas, userEvent, 'search for report')
  return search
}

export const TheUserEditsDuringTheReply: Story = {
  parameters: { assistant: proposing },
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await expect(search.getByRole('alert')).toHaveTextContent('The assistant wants to change this search to "report"')
    await expect(search.getByRole('button', { name: 'Apply' })).toBeVisible()
    await expect(search.getByRole('button', { name: 'Dismiss' })).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('audit')
    await expect(search.getByText('Audit Plan')).toBeVisible()
    await expect(search.queryByText('Sales Report')).toBeNull()
  },
}

export const Apply: Story = {
  parameters: { assistant: proposing },
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await userEvent.click(search.getByRole('button', { name: 'Apply' }))

    await expect(await search.findByText('Sales Report')).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(search.queryByText('Audit Plan')).toBeNull()
    await expect(search.queryByRole('alert')).toBeNull()
  },
}

export const Dismiss: Story = {
  parameters: { assistant: proposing },
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await userEvent.click(search.getByRole('button', { name: 'Dismiss' }))

    await expect(search.queryByRole('alert')).toBeNull()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('audit')
    await expect(search.getByText('Audit Plan')).toBeVisible()
  },
}

export const ANewerProposal: Story = {
  parameters: { assistant: proposing },
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await ask(canvas, userEvent, 'search for budget')

    await expect(search.getByRole('alert')).toHaveTextContent('The assistant wants to change this search to "budget"')
    await expect(search.getAllByRole('alert')).toHaveLength(1)
  },
}

export const ANewQuestionClearsTheNotice: Story = {
  parameters: { assistant: proposing },
  play: async ({ canvas, userEvent }) => {
    const search = await proposingReport(canvas, userEvent)

    await ask(canvas, userEvent, 'hello')

    await expect(search.queryByRole('alert')).toBeNull()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('audit')
  },
}

const proposalDescription = 'The assistant proposes a change'

// An assistant that proposes Search for "report" to every Question, with nothing open in the Workspace.
const alwaysProposing: FakeAssistantApi = {
  workspace: () => [{ type: 'workspace.proposal', id: 'w1', widget: 'search', query: 'report', results: [] }],
}

export const TheToggleShowsNoDotWithoutAProposal: Story = {
  parameters: { assistant: { workspace: () => [] } satisfies FakeAssistantApi },
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for report')

    await expect(toggle(canvas)).not.toHaveAccessibleDescription(proposalDescription)
  },
}

export const TheToggleShowsADotForAProposalWhileCollapsed: Story = {
  parameters: { assistant: alwaysProposing },
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for report')

    await expect(toggle(canvas)).toHaveAccessibleDescription(proposalDescription)
    await expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'false')
  },
}

export const TheToggleShowsNoDotWhileExpanded: Story = {
  parameters: { assistant: alwaysProposing },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas))

    await ask(canvas, userEvent, 'search for report')

    await expect(toggle(canvas)).not.toHaveAccessibleDescription(proposalDescription)
    await expect(toggle(canvas)).toHaveAttribute('aria-expanded', 'true')
  },
}

// The documents these stories read, whole.
const salesReportText: Document = {
  id: '2',
  title: 'Sales Report',
  type: 'Report',
  summary: 'Sales by region for the quarter.',
  body: { format: 'markdown', text: '## By region\n\nThe north sold **most**.' },
}
const leavePolicyText: Document = {
  id: '1',
  title: 'Leave Policy',
  type: 'Policy',
  summary: 'How to book time off.',
  body: { format: 'markdown', text: '## Booking\n\nAsk your manager.' },
}
const reading = { documents: [salesReportText, leavePolicyText] } satisfies FakeDocuments

const documentPanel = (search: ReturnType<typeof workspace>) => search.queryByRole('complementary', { name: 'Document' })

// The assistant showed Search for `query`, and the user opened `title` among its results.
async function opening(canvas: Canvas, userEvent: UserEvent, query: string, title: string) {
  await ask(canvas, userEvent, `search for ${query}`)
  const search = workspace(canvas)
  await userEvent.click(await search.findByRole('button', { name: title }))
  return search
}

export const OpeningAResult: Story = {
  parameters: { documents: reading },
  play: async ({ canvas, userEvent }) => {
    const search = await opening(canvas, userEvent, 'report', 'Sales Report')

    await expect(await search.findByRole('heading', { name: 'Sales Report' })).toBeVisible()
    await expect(search.getByText('Report', { exact: true })).toBeVisible()
    await expect(await search.findByRole('heading', { name: 'By region' })).toBeVisible()
    await expect(search.getByRole('button', { name: 'Back to results' })).toBeVisible()
    await expect(search.queryByRole('searchbox', { name: 'Search' })).toBeNull()
    await expect(search.queryByRole('button', { name: 'Close the document' })).toBeNull()
  },
}

export const BackToResults: Story = {
  parameters: { documents: reading },
  play: async ({ canvas, userEvent }) => {
    const search = await opening(canvas, userEvent, 'report', 'Sales Report')

    await userEvent.click(await search.findByRole('button', { name: 'Back to results' }))

    await expect(await search.findByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(search.getByRole('button', { name: 'Sales Report' })).toBeVisible()
    await expect(documentPanel(search)).toBeNull()
  },
}

export const TheAssistantsNewSearchClosesTheDocument: Story = {
  parameters: { documents: reading },
  play: async ({ canvas, userEvent }) => {
    const search = await opening(canvas, userEvent, 'report', 'Sales Report')
    await expect(await search.findByRole('heading', { name: 'Sales Report' })).toBeVisible()

    await ask(canvas, userEvent, 'search for policy')

    await expect(await search.findByRole('button', { name: 'Leave Policy' })).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('policy')
    await expect(documentPanel(search)).toBeNull()
  },
}

// The assistant showed Search for "policy", the user opened "Leave Policy", and the assistant proposes "report".
async function proposingWhileReading(canvas: Canvas, userEvent: UserEvent) {
  const search = await opening(canvas, userEvent, 'policy', 'Leave Policy')
  await expect(await search.findByRole('heading', { name: 'Leave Policy' })).toBeVisible()
  await ask(canvas, userEvent, 'search for report')
  return search
}

// Its Fake proposes no matter what: ownAssistantApi.logic.test.ts proves the Edit is what causes the Proposal.
export const TheAssistantsSearchWhileReading: Story = {
  parameters: { assistant: proposing, documents: reading },
  play: async ({ canvas, userEvent }) => {
    const search = await proposingWhileReading(canvas, userEvent)

    await expect(search.getByRole('alert')).toHaveTextContent('The assistant wants to change this search to "report"')

    await userEvent.click(search.getByRole('button', { name: 'Dismiss' }))

    await expect(search.queryByRole('alert')).toBeNull()
    await expect(search.getByRole('heading', { name: 'Leave Policy' })).toBeVisible()
    await expect(search.getByRole('button', { name: 'Back to results' })).toBeVisible()
  },
}

export const ApplyingTheSearchWhileReading: Story = {
  parameters: { assistant: proposing, documents: reading },
  play: async ({ canvas, userEvent }) => {
    const search = await proposingWhileReading(canvas, userEvent)

    await userEvent.click(search.getByRole('button', { name: 'Apply' }))

    await expect(await search.findByRole('button', { name: 'Sales Report' })).toBeVisible()
    await expect(search.getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(documentPanel(search)).toBeNull()
  },
}

// A Conversation left with "Sales Report" open in its Workspace's Search.
const leftReading: ConversationRecord = {
  id: 'c1',
  title: 'search for report',
  turns: [{ question: 'search for report', parts: [{ type: 'text', text: 'Done.' }] }],
  workspace: {
    id: 'w1',
    version: 2,
    widget: 'search',
    query: 'report',
    results: [salesReport],
    document: { id: '2', title: 'Sales Report', type: 'Report', summary: 'Sales by region for the quarter.' },
  },
}

export const ReopeningTheConversation: Story = {
  args: { conversationId: 'c1' },
  parameters: { assistant: { conversations: [leftReading], edited } satisfies FakeAssistantApi, documents: reading },
  play: async ({ canvas, userEvent }) => {
    const search = within(await canvas.findByRole('region', { name: 'Workspace' }))

    await expect(await search.findByRole('heading', { name: 'Sales Report' })).toBeVisible()
    await userEvent.click(search.getByRole('button', { name: 'Back to results' }))

    await expect(await search.findByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(search.getByRole('button', { name: 'Sales Report' })).toBeVisible()
  },
}

// The Assistant API fails to open the document, as it does while it cannot read it (`documents.fails`).
export const TheDocumentCantBeLoaded: Story = {
  parameters: { assistant: { ...searching, editsFail: true } satisfies FakeAssistantApi, documents: reading },
  play: async ({ canvas, userEvent, loaded }) => {
    const search = await opening(canvas, userEvent, 'report', 'Sales Report')

    await expect(await search.findByText("This document couldn't be loaded")).toBeVisible()
    await expect(search.getByRole('button', { name: 'Back to results' })).toBeVisible()
    loaded.assistant.recover()
    await userEvent.click(search.getByRole('button', { name: 'Try again' }))

    await expect(await search.findByRole('heading', { name: 'Sales Report' })).toBeVisible()
  },
}

// The Sales Report as the Document Widget's state refers to it: never its text.
const salesReportOpened = {
  widget: 'document',
  document: { id: '2', title: 'Sales Report', type: 'Report', summary: 'Sales by region for the quarter.' },
}

// An assistant that opens Search for "search for X", and the Sales Report for "show me the sales report"; or, as if the
// user had changed the Workspace while it replied, proposes opening it for "open the sales report". Applying the
// Proposal opens it.
const openingDocuments: FakeAssistantApi = {
  workspace: (question) => {
    if (question === 'show me the sales report') return [{ type: 'workspace.update', id: 'w1', version: 2, ...salesReportOpened }]
    if (question === 'open the sales report') return [{ type: 'workspace.proposal', id: 'w1', ...salesReportOpened }]
    return searching.workspace!(question)
  },
  edited: (edit, kept) => (edit.widget === 'document' ? salesReportOpened : edited(edit, kept)),
}

export const TheAssistantOpensADocument: Story = {
  parameters: { assistant: openingDocuments, documents: reading },
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for report')

    await ask(canvas, userEvent, 'show me the sales report')

    const shown = workspace(canvas)
    await expect(shown.getByRole('heading', { name: 'Document' })).toBeVisible()
    await expect(await shown.findByRole('heading', { name: 'Sales Report' })).toBeVisible()
    await expect(shown.getByText('Report', { exact: true })).toBeVisible()
    await expect(await shown.findByRole('heading', { name: 'By region' })).toBeVisible()
    await expect(shown.queryByRole('searchbox', { name: 'Search' })).toBeNull()
    await expect(shown.queryByRole('button', { name: 'Back to results' })).toBeNull()
    await expect(shown.queryByRole('button', { name: 'Close the document' })).toBeNull()
  },
}

// Its Fake proposes no matter what: documentWidget.logic.test.ts proves the user's Edit is what causes the Proposal.
export const TheAssistantProposesADocument: Story = {
  parameters: { assistant: openingDocuments, documents: reading },
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for report')
    await ask(canvas, userEvent, 'open the sales report')
    const shown = workspace(canvas)

    await expect(shown.getByRole('alert')).toHaveTextContent("The assistant wants to open 'Sales Report'")
    await expect(shown.getByRole('heading', { name: 'Search' })).toBeVisible()

    await userEvent.click(shown.getByRole('button', { name: 'Apply' }))

    await expect(await shown.findByRole('heading', { name: 'Document' })).toBeVisible()
    await expect(await shown.findByRole('heading', { name: 'Sales Report' })).toBeVisible()
    await expect(shown.queryByRole('alert')).toBeNull()
  },
}

export const DismissingTheDocument: Story = {
  parameters: { assistant: openingDocuments, documents: reading },
  play: async ({ canvas, userEvent }) => {
    await ask(canvas, userEvent, 'search for report')
    await ask(canvas, userEvent, 'open the sales report')
    const shown = workspace(canvas)

    await userEvent.click(shown.getByRole('button', { name: 'Dismiss' }))

    await expect(shown.queryByRole('alert')).toBeNull()
    await expect(shown.getByRole('heading', { name: 'Search' })).toBeVisible()
    await expect(shown.getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
  },
}

// A Conversation left with the Sales Report open in its Workspace, as the Document Widget.
const leftWithADocument: ConversationRecord = {
  id: 'c1',
  title: 'show me the sales report',
  turns: [{ question: 'show me the sales report', parts: [{ type: 'text', text: 'Done.' }] }],
  workspace: { id: 'w1', version: 2, ...salesReportOpened },
}

export const ReopeningWithADocumentOpen: Story = {
  args: { conversationId: 'c1' },
  parameters: { assistant: { conversations: [leftWithADocument] } satisfies FakeAssistantApi, documents: reading },
  play: async ({ canvas }) => {
    const shown = within(await canvas.findByRole('region', { name: 'Workspace' }))

    await expect(shown.getByRole('heading', { name: 'Document' })).toBeVisible()
    await expect(await shown.findByRole('heading', { name: 'Sales Report' })).toBeVisible()
  },
}
