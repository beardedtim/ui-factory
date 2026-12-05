import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page, type Request } from '@playwright/test'

// You drive the Workspace search too (assistant ticket 03).

// Every search takes 2 seconds / fails while these files exist in the repo root (see src/features/search.server.ts).
const slowFlag = join(import.meta.dirname, '..', '.search-slow')
const failFlag = join(import.meta.dirname, '..', '.search-fails')

const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')
const searchBox = (page: Page) => workspace(page).getByRole('searchbox', { name: 'Search' })
const results = (page: Page) => workspace(page).getByRole('listitem')
const searching = (page: Page) => workspace(page).getByRole('status')

// What the fixture documents hold for these Queries (src/features/documents.ts), in order.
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

test.afterEach(() => {
  rmSync(slowFlag, { force: true })
  rmSync(failFlag, { force: true })
})

test.describe('Typing in the Workspace search', () => {
  test('changing the box to "report" shows "Searching…", then the results for "report", and the chat does not change', async ({
    page,
  }) => {
    await showingPolicy(page)
    const questions: Request[] = []
    page.on('request', (request) => isQuestion(request) && questions.push(request))
    writeFileSync(slowFlag, '')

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
    writeFileSync(failFlag, '')

    await searchBox(page).fill('report')

    await expect(workspace(page).getByText('Search failed, try again')).toBeVisible()
    rmSync(failFlag)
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
