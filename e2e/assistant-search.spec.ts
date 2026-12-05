import { createServer, type Server } from 'node:http'
import { expect, test, type Page } from '@playwright/test'
import { otherAssistantPort, servers } from './servers'

// The assistant opens Search in the Workspace (assistant ticket 02).

const chat = (page: Page) => page.getByRole('region', { name: 'Chat' })
const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const workspaceToggle = (page: Page) => page.getByRole('button', { name: 'Workspace' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')
const searchBox = (page: Page) => workspace(page).getByRole('searchbox', { name: 'Search' })
const results = (page: Page) => workspace(page).getByRole('listitem')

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
async function open(page: Page, url = '/assistant') {
  await page.goto(url)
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

test.describe('The assistant opens Search', () => {
  test('asking "search for policy" expands the Workspace, showing Search with "policy" and the matching documents, and the reply gives the count', async ({
    page,
  }) => {
    await open(page)
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')

    await ask(page, 'search for policy')

    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(workspace(page).getByRole('heading', { name: 'Search' })).toBeVisible()
    await expect(searchBox(page)).toHaveValue('policy')
    await expect(results(page)).toHaveCount(5)
    await expect(results(page)).toContainText(policyTitles)
    await expect(results(page).first()).toContainText('Policy')
    await expect(results(page).first()).toContainText('How many days off you get each year and how to book them.')
    await expect(messages(page).last()).toHaveText('I found 5 documents for "policy".')
  })

  test('the stream carries a Workspace event with the widget name, the Query and the results', async ({ page }) => {
    await open(page)

    const [response] = await Promise.all([
      page.waitForResponse((response) => response.request().method() === 'POST'),
      ask(page, 'search for policy'),
    ])

    const body = await response.text()
    const update = /event: workspace\.update\ndata: (.*)\n\n/.exec(body)?.[1]
    const { widget, query, results } = JSON.parse(update ?? '{}')
    expect({ widget, query }).toEqual({ widget: 'search', query: 'policy' })
    expect(results.map(({ title }: { title: string }) => title)).toEqual(policyTitles)
  })
})

test.describe('Asking with "find"', () => {
  test('asking "find report" shows Search with "report" and its results', async ({ page }) => {
    await open(page)

    await ask(page, 'find report')

    await expect(searchBox(page)).toHaveValue('report')
    await expect(results(page)).toHaveCount(5)
    await expect(results(page)).toContainText(reportTitles)
    await expect(messages(page).last()).toHaveText('I found 5 documents for "report".')
  })
})

test.describe('The assistant changes the search', () => {
  test('asking "search for report" after "policy" shows "report" and its results in the same Search widget', async ({
    page,
  }) => {
    await open(page)
    await ask(page, 'search for policy')
    await expect(searchBox(page)).toHaveValue('policy')

    await ask(page, 'search for report')

    await expect(searchBox(page)).toHaveCount(1)
    await expect(searchBox(page)).toHaveValue('report')
    await expect(results(page)).toContainText(reportTitles)
    await expect(workspace(page).getByText('Annual Leave Policy')).toBeHidden()
  })

  test('a collapsed Workspace expands again to show the new search', async ({ page }) => {
    await open(page)
    await ask(page, 'search for policy')
    await workspaceToggle(page).click()
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')

    await ask(page, 'search for report')

    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(searchBox(page)).toHaveValue('report')
  })
})

test.describe('No matches', () => {
  test('asking "search for zzzz" shows "No results for "zzzz"", and the reply says no documents were found', async ({
    page,
  }) => {
    await open(page)

    await ask(page, 'search for zzzz')

    await expect(searchBox(page)).toHaveValue('zzzz')
    await expect(workspace(page).getByText('No results for "zzzz"')).toBeVisible()
    await expect(results(page)).toHaveCount(0)
    await expect(messages(page).last()).toHaveText('I found no documents for "zzzz".')
  })
})

test.describe('Same results as the Search page', () => {
  test('/search?q=policy shows the same documents the Assistant showed for "search for policy"', async ({
    page,
    context,
  }) => {
    await open(page)
    await ask(page, 'search for policy')
    await expect(results(page)).toHaveCount(5)
    const inTheWorkspace = await results(page).allTextContents()

    const searchPage = await context.newPage()
    await searchPage.goto('/search?q=policy')

    await expect(searchPage.getByRole('listitem')).toHaveText(inTheWorkspace)
  })
})

test.describe('The user collapses the Workspace', () => {
  test('collapsing and expanding the Workspace still shows "policy" and its results', async ({ page }) => {
    await open(page)
    await ask(page, 'search for policy')
    await expect(results(page)).toHaveCount(5)

    await workspaceToggle(page).click()
    await expect(searchBox(page)).toBeHidden()
    await workspaceToggle(page).click()

    await expect(searchBox(page)).toHaveValue('policy')
    await expect(results(page)).toContainText(policyTitles)
  })
})

test.describe('Events the UI does not know, from another assistant', () => {
  let other: Server

  // A fake Assistant API: "search for policy" opens Search, "show a chart" sends an Event for a widget the UI does not
  // have, and anything else an Event type the UI does not know. Each comes with a Reply.
  test.beforeAll(async () => {
    other = createServer(async (request, response) => {
      const cors = {
        'access-control-allow-origin': servers.otherAssistant.url,
        'access-control-allow-headers': 'content-type',
      }
      if (request.method === 'OPTIONS') return void response.writeHead(204, cors).end()
      // It keeps no Conversations: it only answers Questions.
      if (request.method !== 'POST' || request.url !== '/assistant/questions') return void response.writeHead(404, cors).end()
      let body = ''
      for await (const chunk of request) body += chunk
      const { question } = JSON.parse(body)
      const extra =
        question === 'search for policy'
          ? `event: workspace.update\ndata: ${JSON.stringify({
              widget: 'search',
              query: 'policy',
              results: [{ id: '1', title: 'Fake Policy', type: 'Policy', snippet: 'From the fake API.' }],
            })}\n\n`
          : question === 'show a chart'
            ? 'event: workspace.update\ndata: {"widget":"chart","series":[1,2,3]}\n\n'
            : 'event: workspace.highlight\ndata: {"widget":"search","id":"1"}\n\n'
      response.writeHead(200, { ...cors, 'content-type': 'text/event-stream' })
      response.end(
        'event: message.start\ndata: {"id":"fake-1"}\n\n' +
          extra +
          `event: text.delta\ndata: ${JSON.stringify({ text: `Fake reply to "${question}".` })}\n\n` +
          'event: message.end\ndata: {}\n\n',
      )
    })
    await new Promise<void>((resolve) => other.listen(otherAssistantPort, resolve))
  })

  test.afterAll(() => new Promise<void>((resolve) => other.close(() => resolve())))

  test('an event for an unknown widget: the reply still shows and the Workspace is unchanged', async ({ page }) => {
    await open(page, `${servers.otherAssistant.url}/assistant`)
    await ask(page, 'search for policy')
    await expect(results(page)).toHaveText(['Fake PolicyPolicyFrom the fake API.'])

    await ask(page, 'show a chart')

    await expect(messages(page).last()).toHaveText('Fake reply to "show a chart".')
    await expect(chat(page).getByText('Something went wrong, try again')).toBeHidden()
    await expect(searchBox(page)).toHaveValue('policy')
    await expect(results(page)).toHaveText(['Fake PolicyPolicyFrom the fake API.'])
  })

  test('an event for an unknown widget leaves an empty Workspace empty and collapsed', async ({ page }) => {
    await open(page, `${servers.otherAssistant.url}/assistant`)

    await ask(page, 'show a chart')

    await expect(messages(page).last()).toHaveText('Fake reply to "show a chart".')
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await workspaceToggle(page).click()
    await expect(workspace(page)).toContainText('Nothing in the Workspace yet')
  })

  test('an unknown event type: the reply still shows and nothing else changes', async ({ page }) => {
    await open(page, `${servers.otherAssistant.url}/assistant`)

    await ask(page, 'hello')

    await expect(messages(page)).toHaveText(['hello', 'Fake reply to "hello".'])
    await expect(chat(page).getByText('Something went wrong, try again')).toBeHidden()
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await workspaceToggle(page).click()
    await expect(workspace(page)).toContainText('Nothing in the Workspace yet')
  })
})
