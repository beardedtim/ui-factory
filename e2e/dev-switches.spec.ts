import { expect, test, type Page } from '@playwright/test'
import { setDevSwitch } from './devSwitches'
import { servers } from './servers'

const main = (page: Page) => page.getByRole('main')

test.describe("A test's Dev switches are its own", () => {
  test('while one browser has search fails on, another searching the same server at the same time gets its results', async ({
    page,
    browser,
  }) => {
    const other = await (await browser.newContext()).newPage()
    await setDevSwitch(page, 'search.fails', true)

    await Promise.all([page.goto(`${servers.all.url}/search?q=policy`), other.goto(`${servers.all.url}/search?q=policy`)])

    await expect(main(page).getByText('Search failed, try again', { exact: true })).toBeVisible()
    await expect(main(other).getByRole('listitem')).toHaveCount(5)
    await expect(main(other).getByText('Search failed, try again', { exact: true })).toBeHidden()
    await other.context().close()
  })
})
