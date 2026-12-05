import { expect, test, type Page } from '@playwright/test'

// The assistant proposes instead of overwriting (assistant ticket 04).

const workspace = (page: Page) => page.getByRole('region', { name: 'Workspace' })
const workspaceToggle = (page: Page) => page.getByRole('button', { name: 'Workspace' })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const messages = (page: Page) => page.getByRole('list', { name: 'Messages' }).getByRole('listitem')
const searchBox = (page: Page) => workspace(page).getByRole('searchbox', { name: 'Search' })
const results = (page: Page) => workspace(page).getByRole('listitem')
const notice = (page: Page) => workspace(page).getByRole('alert')

// What the fixture documents hold for these Queries (src/infrastructure/fixtureDocuments.ts), in order.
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

const isEdit = (url: string) => url.includes('/api/assistant/workspaces/')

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

// Changes the Workspace search box, and waits until the Assistant API has the change.
async function edit(page: Page, query: string) {
  await Promise.all([page.waitForResponse((response) => isEdit(response.url())), searchBox(page).fill(query)])
}

// Opens the page and asks the assistant to search for "policy".
async function showingPolicy(page: Page) {
  await open(page)
  await ask(page, 'search for policy')
  await expect(results(page)).toHaveText(policyTitles.map((title) => new RegExp(title)))
}

// Asks the assistant to search for `query` and, while it is thinking, before the Assistant API gets the Question, does
// what the user does `meanwhile`; then waits for the Reply.
async function duringTheReply(page: Page, query: string, meanwhile: () => Promise<void>) {
  await page.route(
    '**/api/assistant/questions',
    async (route) => {
      await expect(page.getByText('Assistant is thinking…')).toBeVisible()
      await meanwhile()
      await route.continue()
    },
    { times: 1 },
  )
  await ask(page, `search for ${query}`)
}

// Asks the assistant to search for `query` and, before the Reply arrives, changes the box to `edited`.
async function editDuringTheReply(page: Page, query: string, edited: string) {
  await duringTheReply(page, query, () => edit(page, edited))
}

// Search shows "policy", and the user changed it to "audit" while the assistant searched for "report".
async function proposingReport(page: Page) {
  await showingPolicy(page)
  await editDuringTheReply(page, 'report', 'audit')
  await expect(notice(page)).toContainText('The assistant wants to change this search to "report"')
}

test.describe('No edit during the reply', () => {
  test('asking "search for report" without touching the Workspace changes the widget to "report" directly, with no notice', async ({
    page,
  }) => {
    await showingPolicy(page)

    await ask(page, 'search for report')

    await expect(searchBox(page)).toHaveValue('report')
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))
    await expect(notice(page)).toHaveCount(0)
  })
})

test.describe('The user edits during the reply', () => {
  test('changing the box to "audit" before the reply arrives keeps "audit", and a notice offers "report" with Apply and Dismiss', async ({
    page,
  }) => {
    await showingPolicy(page)

    await editDuringTheReply(page, 'report', 'audit')

    await expect(notice(page)).toHaveText(/The assistant wants to change this search to "report"/)
    await expect(notice(page).getByRole('button', { name: 'Apply' })).toBeVisible()
    await expect(notice(page).getByRole('button', { name: 'Dismiss' })).toBeVisible()
    await expect(searchBox(page)).toHaveValue('audit')
    await expect(workspace(page).getByText('No results for "audit"')).toBeVisible()
    await expect(results(page)).toHaveCount(0)
  })
})

test.describe('Apply', () => {
  test('clicking Apply removes the notice and shows "report" and its results, and "what am I looking at?" names "report"', async ({
    page,
  }) => {
    await proposingReport(page)

    await notice(page).getByRole('button', { name: 'Apply' }).click()

    await expect(notice(page)).toHaveCount(0)
    await expect(searchBox(page)).toHaveValue('report')
    await expect(results(page)).toHaveText(reportTitles.map((title) => new RegExp(title)))
    await ask(page, 'what am I looking at?')
    await expect(messages(page).last()).toHaveText('You\'re looking at 5 results for "report".')
  })
})

test.describe('Dismiss', () => {
  test('clicking Dismiss removes the notice and keeps "audit", and "what am I looking at?" names "audit"', async ({
    page,
  }) => {
    await proposingReport(page)

    await notice(page).getByRole('button', { name: 'Dismiss' }).click()

    await expect(notice(page)).toHaveCount(0)
    await expect(searchBox(page)).toHaveValue('audit')
    await expect(workspace(page).getByText('No results for "audit"')).toBeVisible()
    await ask(page, 'what am I looking at?')
    await expect(messages(page).last()).toHaveText('You\'re looking at no results for "audit".')
  })
})

test.describe('A newer proposal', () => {
  test('asking "search for budget" and editing the box again before the reply makes the notice offer "budget" in place of "report"', async ({
    page,
  }) => {
    await proposingReport(page)

    await editDuringTheReply(page, 'budget', 'travel')

    await expect(notice(page)).toHaveCount(1)
    await expect(notice(page)).toHaveText(/The assistant wants to change this search to "budget"/)
    await expect(searchBox(page)).toHaveValue('travel')
  })
})

test.describe('A new question clears the notice', () => {
  test('sending "hello" removes the notice', async ({ page }) => {
    await proposingReport(page)

    await ask(page, 'hello')

    await expect(notice(page)).toHaveCount(0)
    await expect(searchBox(page)).toHaveValue('audit')
  })
})

test.describe('The Workspace is collapsed', () => {
  test('collapsing the Workspace after editing it, during the reply, shows a dot on its toggle, and expanding it shows the notice', async ({
    page,
  }) => {
    await showingPolicy(page)

    await duringTheReply(page, 'report', async () => {
      await edit(page, 'audit')
      await workspaceToggle(page).click()
      await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    })

    await expect(workspaceToggle(page)).toHaveAccessibleDescription('The assistant proposes a change')
    await workspaceToggle(page).click()
    await expect(workspaceToggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(notice(page)).toHaveText(/The assistant wants to change this search to "report"/)
    await expect(workspaceToggle(page)).not.toHaveAccessibleDescription('The assistant proposes a change')
  })
})
