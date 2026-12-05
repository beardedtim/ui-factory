import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Every search fails while this file exists in the repo root (see src/features/search.server.ts).
const failFlag = join(import.meta.dirname, '..', '.search-fails')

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

const type = (page: Page, query: string, delay = 80) => box(page).pressSequentially(query, { delay })

// Exactly these results, in this order, each identified by its title.
const expectResults = (page: Page, titles: string[]) =>
  expect(results(page)).toHaveText(titles.map((title) => new RegExp(title)))

// Only this message, and no results.
async function expectOnly(page: Page, message: string) {
  await expect(main(page).getByText(message, { exact: true })).toBeVisible()
  await expect(results(page)).toHaveCount(0)
}

test.afterEach(() => rmSync(failFlag, { force: true }))

test.describe('Search, as in foundations ticket 06', () => {
  test('typing "policy" shows, after a short pause, every matching document with its title, type and snippet', async ({
    page,
  }) => {
    await open(page, '/search')

    await type(page, 'policy')

    await expectResults(page, policyTitles)
    await expect(results(page).first()).toContainText('Annual Leave Policy')
    await expect(results(page).first().getByText('Policy', { exact: true })).toBeVisible()
    await expect(results(page).first()).toContainText('How many days off you get each year and how to book them.')
  })

  test('typing "POLICY" shows the same results', async ({ page }) => {
    await open(page, '/search')

    await type(page, 'POLICY')

    await expectResults(page, policyTitles)
  })

  test('typing "report" quickly shows matches for "report", not for a partial word', async ({ page }) => {
    await open(page, '/search')
    const searched: string[] = []
    page.on('framenavigated', (frame) => frame === page.mainFrame() && searched.push(new URL(frame.url()).search))

    await type(page, 'report', 30)

    await expectResults(page, reportTitles)
    await page.waitForTimeout(500)
    expect(searched).toEqual(['?q=report'])
  })

  test('the address bar shows /search?q=policy after searching for "policy"', async ({ page }) => {
    await open(page, '/search')

    await type(page, 'policy')

    await expect(page).toHaveURL(/\/search\?q=policy$/)
  })

  test('opening /search?q=policy shows "policy" in the box and its results already showing', async ({ page }) => {
    await page.goto('/search?q=policy')

    await expect(box(page)).toHaveValue('policy')
    await expectResults(page, policyTitles)
  })

  test.describe('with JavaScript disabled', () => {
    test.use({ javaScriptEnabled: false })

    test('opening /search?q=report shows the matching results', async ({ page }) => {
      await page.goto('/search?q=report')

      await expect(box(page)).toHaveValue('report')
      await expectResults(page, reportTitles)
    })
  })
})

test.describe('Search states, as in foundations ticket 07', () => {
  test('/search with no query shows "Search the documents" and no results', async ({ page }) => {
    await page.goto('/search')

    await expectOnly(page, 'Search the documents')
  })

  test('clearing the box after searching "policy" shows the prompt again, with the address bar at /search', async ({
    page,
  }) => {
    await open(page, '/search')
    await type(page, 'policy')
    await expectResults(page, policyTitles)

    await box(page).fill('')

    await expect(page).toHaveURL(/\/search$/)
    await expectOnly(page, 'Search the documents')
  })

  test('searching "zzzz" shows No results for "zzzz"', async ({ page }) => {
    await open(page, '/search')

    await type(page, 'zzzz')

    await expectOnly(page, 'No results for "zzzz"')
  })

  test('while searches are forced to fail, searching "policy" shows "Search failed, try again" with a Retry button', async ({
    page,
  }) => {
    await open(page, '/search')
    writeFileSync(failFlag, '')

    await type(page, 'policy')

    await expectOnly(page, 'Search failed, try again')
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  })

  test('once searches work again, clicking Retry shows the results for "policy"', async ({ page }) => {
    await open(page, '/search')
    writeFileSync(failFlag, '')
    await type(page, 'policy')
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
    rmSync(failFlag)

    await page.getByRole('button', { name: 'Retry' }).click()

    await expectResults(page, policyTitles)
    await expect(page).toHaveURL(/\/search\?q=policy$/)
  })
})
