import { expect, test, type Page } from '@playwright/test'
import { servers } from './servers'

const notFound = (page: Page) => page.getByRole('main').getByRole('heading', { name: 'Page not found' })

test.describe('Unknown addresses show Page not found, as in foundations ticket 08', () => {
  test('opening /no-such-page shows Page not found under the header and nav, with status 404', async ({ page }) => {
    const response = await page.goto(`${servers.all.url}/no-such-page`)

    expect(response?.status()).toBe(404)
    await expect(notFound(page)).toBeVisible()
    await expect(page.getByRole('main')).toContainText("There's nothing at this address.")
    await expect(page.getByRole('navigation').getByRole('link')).toHaveText(['Search', 'Assistant'])
  })

  test('an unknown address under a known feature shows Page not found', async ({ page }) => {
    await page.goto(`${servers.searchOnly.url}/search/anything`)

    await expect(notFound(page)).toBeVisible()
  })

  test('Go home opens the home page', async ({ page }) => {
    await page.goto(`${servers.all.url}/no-such-page`)

    await page.getByRole('main').getByRole('link', { name: 'Go home' }).click()

    await expect(page).toHaveURL(`${servers.all.url}/`)
    await expect(page.getByRole('main').getByRole('link')).toHaveText(['Search', 'Assistant'])
  })

  test('the app serves a favicon', async ({ request }) => {
    const response = await request.get(`${servers.all.url}/favicon.ico`)

    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toMatch(/^image\//)
  })
})
