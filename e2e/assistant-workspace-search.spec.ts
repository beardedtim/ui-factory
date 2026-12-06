import { expect, test, type Page, type Request } from '@playwright/test'
import { setDevSwitch } from './devSwitches'

// You drive the Workspace search too (assistant ticket 03).

const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')
const searchBox = (page: Page) => workspace(page).getByRole('searchbox', { name: 'Search' })
const results = (page: Page) => workspace(page).getByRole('listitem')
const searching = (page: Page) => workspace(page).getByRole('status')

// What the fixture documents hold for these Queries (src/search/fixtureDocuments.edge.ts), in order.
const policyTitles = [
  'Annual Leave Policy',
  'Remote Working Policy',
  'Expenses Policy',
  'Travel Guidelines',
  'Data Protection Policy',
]
const reportTitles = [
  'Annual Report 2025',
  'Quarterly Sales Report',
  'Incident Report: Website Outage',
  'Security Awareness Training',
  'Accessibility Statement',
]

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page) {
  await page.goto('/assistant')
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

// Asks a Question and waits for its Reply.
async function ask(page: Page, question: string) {
  const replies = await messages(page).count()
  await box(page).fill(question)
  await box(page).press('Enter')
  await expect(messages(page)).toHaveCount(replies + 2)
  // The Reply streams in: it is complete once Stop gives way to Send.
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden()
}

// Opens the page and asks the assistant to search for "policy".
async function showingPolicy(page: Page) {
  await open(page)
  await ask(page, 'search for policy')
  await expect(results(page)).toHaveText(policyTitles.map((title) => new RegExp(title)))
}

const isEdit = (request: Request) => request.method() === 'PUT' && request.url().includes('/api/assistant/workspaces/')
const isQuestion = (request: Request) => request.url().endsWith('/api/assistant/questions')

test.describe('Typing in the Workspace search', () => {
  test('changing the box to "report" shows "Searching…", then the results for "report", and the chat does not change', async ({
    page,
  }) => {
    await showingPolicy(page)
    const questions: Request[] = []
    page.on('request', (request) => isQuestion(request) && questions.push(request))
    await setDevSwitch(page, 'search.slow', true)

    await searchBox(page).fill('report')

    await expect(searching(page)).toHaveText('Searching…')
    await expect(results(page)).toHaveCount(0)
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))
    await expect(searching(page)).toHaveText('')
    await expect(messages(page)).toHaveText(['search for policy', 'I found 5 documents for "policy".'])
    expect(questions).toEqual([])
  })

  test('the edit goes to the Assistant API as a plain request, to the Workspace the API made, and its answer carries the results', async ({
    page,
  }) => {
    const [opened] = await Promise.all([
      page.waitForResponse((response) => isQuestion(response.request())),
      showingPolicy(page),
    ])
    const workspaceId = /"id":"([^"]+)","version":\d+,"widget":"search"/.exec(await opened.text())?.[1]

    const [edit] = await Promise.all([page.waitForRequest(isEdit), searchBox(page).fill('report')])

    expect(edit.url()).toMatch(new RegExp(`/api/assistant/workspaces/${workspaceId}$`))
    expect(edit.postDataJSON()).toEqual({ widget: 'search', query: 'report' })
    const answer = await (await edit.response())?.json()
    expect({ id: answer.id, widget: answer.widget, query: answer.query }).toEqual({
      id: workspaceId,
      widget: 'search',
      query: 'report',
    })
    expect(answer.results.map(({ title }: { title: string }) => title)).toEqual(reportTitles)
  })
})

test.describe('The assistant is told on the next question', () => {
  test('after the user changed the box to "report", "what am I looking at?" names "report" and its count', async ({
    page,
  }) => {
    await showingPolicy(page)
    await searchBox(page).fill('report')
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))

    const [question] = await Promise.all([page.waitForRequest(isQuestion), ask(page, 'what am I looking at?')])

    await expect(messages(page).last()).toHaveText('You\'re looking at 5 results for "report".')
    expect(question.postDataJSON().workspace).toMatchObject({ widget: 'search', query: 'report' })
  })
})

test.describe('Nothing open', () => {
  test('"what am I looking at?" with nothing in the Workspace gets the default reply', async ({ page }) => {
    await open(page)

    await ask(page, 'what am I looking at?')

    await expect(messages(page).last()).toHaveText('I can search the documents for you. Try "search for policy".')
  })
})

test.describe('Clearing the box', () => {
  test('clearing the box shows "Search the documents", and "what am I looking at?" says nothing is searched yet', async ({
    page,
  }) => {
    await showingPolicy(page)

    const [edit] = await Promise.all([
      page.waitForResponse((response) => isEdit(response.request())),
      searchBox(page).fill(''),
    ])

    await expect(workspace(page).getByText('Search the documents')).toBeVisible()
    await expect(results(page)).toHaveCount(0)
    expect(await edit.json()).toMatchObject({ widget: 'search', query: '', results: [] })
    await ask(page, 'what am I looking at?')
    await expect(messages(page).last()).toHaveText("You're not searching for anything yet.")
  })
})

test.describe("The user's search fails", () => {
  test('a failing search shows "Search failed, try again", and Retry shows the results once it works', async ({
    page,
  }) => {
    await showingPolicy(page)
    await setDevSwitch(page, 'search.fails', true)

    await searchBox(page).fill('report')

    await expect(workspace(page).getByText('Search failed, try again')).toBeVisible()
    await setDevSwitch(page, 'search.fails', false)
    await workspace(page).getByRole('button', { name: 'Retry' }).click()
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))
    await expect(workspace(page).getByText('Search failed, try again')).toBeHidden()
  })
})

test.describe("The Workspace survives the user's edit", () => {
  test('after the user changed the box to "report", "search for policy" shows "policy" and its results', async ({
    page,
  }) => {
    await showingPolicy(page)
    await searchBox(page).fill('report')
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))

    await ask(page, 'search for policy')

    await expect(searchBox(page)).toHaveValue('policy')
    await expect(results(page)).toHaveText(policyTitles.map((title) => new RegExp(title)))
  })
})

test.describe("Reading a document in the Workspace's Search (documents ticket 02)", () => {
  test('opening "Incident Report: Website Outage" shows it in place of the results, the assistant knows it is being read, and Back to results shows "report" again', async ({
    page,
  }) => {
    await open(page)
    await ask(page, 'search for report')
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))

    // Opening it is the user's Edit, which the next Question carries once the API has answered it.
    await Promise.all([
      page.waitForResponse((response) => isEdit(response.request())),
      workspace(page).getByRole('button', { name: 'Incident Report: Website Outage' }).click(),
    ])

    const document = workspace(page).getByRole('complementary', { name: 'Document' })
    await expect(document.getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
    await expect(document.getByRole('heading', { name: 'What happened' })).toBeVisible()
    await expect(searchBox(page)).toBeHidden()

    await ask(page, 'what is this about?')
    await expect(messages(page).last()).toContainText('Incident Report: Website Outage')
    await expect(messages(page).last()).toContainText('expired certificate')

    await workspace(page).getByRole('button', { name: 'Back to results' }).click()
    await expect(searchBox(page)).toHaveValue('report')
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))
  })
})
