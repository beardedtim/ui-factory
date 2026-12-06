import { expect, test, type Page } from '@playwright/test'
import { setDevSwitch } from './devSwitches'

// Search's user journeys. How search looks at each moment (the searching indicator, the wait after typing, the
// results, no results and failed states) is checked by the Search view and page stories and the useSearch session
// tests, in src/search.

// The fixture documents whose title or snippet contains "policy" / "report", ignoring case, in order.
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

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search' })
const main = (page: Page) => page.getByRole('main')
const results = (page: Page) => main(page).getByRole('listitem')

// Opens the page and waits until React owns the server-rendered HTML, so typing reaches it.
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('header') ?? {}).some((key) => key.startsWith('__reactFiber')),
  )
}

const type = (page: Page, query: string) => box(page).pressSequentially(query, { delay: 80 })

// Exactly these results, in this order, each identified by its title.
const expectResults = (page: Page, titles: string[]) =>
  expect(results(page)).toHaveText(titles.map((title) => new RegExp(title)))

test('searching from the home page finds the documents, the address bar follows the Query, and Back leaves Search', async ({
  page,
}) => {
  await open(page, '/')
  await page.getByRole('navigation').getByRole('link', { name: 'Search' }).click()
  await expect(main(page).getByText('Search the documents', { exact: true })).toBeVisible()

  await type(page, 'policy')

  await expectResults(page, policyTitles)
  await expect(results(page).first()).toContainText('How many days off you get each year and how to book them.')
  await expect(page).toHaveURL(/\/search\?q=policy$/)

  await box(page).fill('report')
  await expectResults(page, reportTitles)
  await expect(page).toHaveURL(/\/search\?q=report$/)

  await box(page).fill('')
  await expect(main(page).getByText('Search the documents', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/search$/)

  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
})

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('opening a shared link to /search?q=report shows the Query and its results', async ({ page }) => {
    await page.goto('/search?q=report')

    await expect(box(page)).toHaveValue('report')
    await expectResults(page, reportTitles)
  })
})

// It opens a shared link, so the server renders the failure: typing a search that fails is checked by the stories.
test('a shared link to a search that fails says so with Retry, and once searches work again Retry shows the results', async ({
  page,
}) => {
  await setDevSwitch(page, 'search.fails', true)
  await open(page, '/search?q=policy')
  await expect(box(page)).toHaveValue('policy')
  await expect(main(page).getByText('Search failed, try again', { exact: true })).toBeVisible()
  await setDevSwitch(page, 'search.fails', false)

  await page.getByRole('button', { name: 'Retry' }).click()

  await expectResults(page, policyTitles)
  await expect(page).toHaveURL(/\/search\?q=policy$/)
})

test("a result opens its document beside the results, which the link keeps on reload, until it's closed", async ({
  page,
}) => {
  const panel = page.getByRole('complementary', { name: 'Document' })
  const outage = results(page).filter({ hasText: 'Incident Report: Website Outage' })
  await setDevSwitch(page, 'documents.fails', true)
  await open(page, '/search?q=report')

  await page.getByRole('button', { name: 'Incident Report: Website Outage' }).click()
  await expect(panel.getByText("This document couldn't be loaded", { exact: true })).toBeVisible()
  await expect(results(page)).toHaveCount(reportTitles.length)
  await setDevSwitch(page, 'documents.fails', false)
  await panel.getByRole('button', { name: 'Try again' }).click()

  await expect(panel.getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'What happened' })).toBeVisible()
  await expect(outage).toHaveAttribute('aria-current', 'true')
  await expect(page).toHaveURL(/\/search\?q=report&document=9$/)

  await page.reload()
  await expect(box(page)).toHaveValue('report')
  await expect(panel.getByRole('heading', { name: 'What happened' })).toBeVisible()
  await expect(outage).toHaveAttribute('aria-current', 'true')

  await panel.getByRole('button', { name: 'Close the document' }).click()
  await expect(panel).toBeHidden()
  await expect(outage).not.toHaveAttribute('aria-current')
  await expect(page).toHaveURL(/\/search\?q=report$/)
})
