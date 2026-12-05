// Records the browser-visible Manual Test Steps 1-6 of assistant-engine ticket 01. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant-engine/01-assistant-shows-its-steps/record.mjs
import * as v from '../../assistant/lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const reply = (page, n = 1) => v.messages(page).nth(n)
const step = (page, title, n = 1) => reply(page, n).getByRole('group', { name: title, exact: true })
const running = (locator) => locator.getByRole('status', { name: 'Running' })
const searched = 'Searched for "policy" · 5 documents'
const slowly = { timeout: 20000 }

// Records the Reply's parts each time they change: a Step as its title, marked while it runs, text as its text.
const watchParts = (page) =>
  page.evaluate(() => {
    window.__seen = []
    const list = document.querySelector('[aria-label="Messages"]')
    new MutationObserver(() => {
      const timeline = list.querySelectorAll(':scope > li')[1]?.firstElementChild
      const parts = [...(timeline?.children ?? [])].map((part) =>
        part.getAttribute('role') === 'group'
          ? `[step] ${part.getAttribute('aria-label')}${part.querySelector('[role=status]') ? ' (spinner)' : ''}`
          : `[text] ${part.textContent}`,
      )
      const key = JSON.stringify(parts)
      if (parts.length && JSON.stringify(window.__seen.at(-1)) !== key) window.__seen.push(parts)
    }).observe(list, { subtree: true, childList: true, characterData: true, attributes: true })
  })

try {
  await record('1-step-appears-and-order', async (page) => {
    v.setFlag('.assistant-slow')
    await watchParts(page)
    await v.ask(page, 'research policy')
    await expect(running(step(page, 'Searching for "policy"'))).toBeVisible(slowly)
    await shot(page, '1a-searching-with-spinner')
    await expect(step(page, searched)).toBeVisible(slowly)
    await expect(running(step(page, searched))).toHaveCount(0)
    await shot(page, '1b-searched')
    await expect(v.send(page)).toBeVisible(slowly)
    v.clearFlag('.assistant-slow')
    await expect(running(reply(page))).toHaveCount(0)
    await shot(page, '1c-complete')
    const seen = await page.evaluate(() => window.__seen)
    console.log(`1: the reply's parts as they arrived:\n${seen.map((parts) => `   ${parts.join(' | ')}`).join('\n')}`)
    const last = seen.at(-1).map((part) => part.slice(0, 7))
    if (JSON.stringify(last) !== JSON.stringify(['[text] ', '[step] ', '[step] ', '[text] ']))
      throw new Error(`Expected text, step, step, text; got ${last}`)
    const box = async (locator) => (await locator.boundingBox()).y
    const tops = [
      await box(reply(page).getByText('Let me look that up.')),
      await box(step(page, searched)),
      await box(step(page, 'Read "Annual Leave Policy"')),
      await box(reply(page).getByText(/^I found 5 documents/)),
    ]
    if (tops.some((top, i) => i > 0 && top <= tops[i - 1])) throw new Error(`Parts not each below the last: ${tops}`)
  })

  await record('2-look-inside-a-step', async (page) => {
    await v.ask(page, 'research policy')
    await expect(v.send(page)).toBeVisible(slowly)
    const toggle = step(page, searched).getByRole('button', { name: searched })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await page.waitForTimeout(500)
    await toggle.click()
    await expect(step(page, searched).getByRole('listitem')).toHaveText([
      'Annual Leave Policy',
      'Remote Working Policy',
      'Expenses Policy',
      'Travel Guidelines',
      'Data Protection Policy',
    ])
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await page.waitForTimeout(300) // the chevron's turn down, 0.15 seconds
    await shot(page, '2a-expanded')
    await page.waitForTimeout(800)
    await toggle.click()
    await expect(step(page, searched).getByRole('listitem')).toHaveCount(0)
    await shot(page, '2b-collapsed')
  })

  await record('3-finds-nothing', async (page) => {
    await v.ask(page, 'research zzzz')
    await expect(v.send(page)).toBeVisible(slowly)
    const nothing = step(page, 'Searched for "zzzz" · no documents')
    await nothing.getByRole('button').click()
    await expect(nothing.getByText('Nothing found')).toBeVisible()
    await expect(reply(page)).toContainText('I found no documents about "zzzz".')
    await shot(page, '3-nothing-found')
  })

  await record('4-step-fails', async (page) => {
    v.setFlag('.search-fails')
    await v.ask(page, 'research policy')
    await expect(v.send(page)).toBeVisible(slowly)
    v.clearFlag('.search-fails')
    const failed = step(page, 'Search for "policy" failed')
    await expect(failed.getByRole('img', { name: 'Failed' })).toBeVisible()
    await expect(reply(page)).toContainText('I could not look up "policy": the search failed.')
    await expect(reply(page).getByText(/Stopped|Response interrupted/)).toHaveCount(0)
    await expect(v.chat(page).getByText('Something went wrong, try again')).toHaveCount(0)
    await shot(page, '4-step-failed')
  })

  await record('5-workspace-left-alone', async (page) => {
    const searchBox = v.workspace(page).getByRole('searchbox', { name: 'Search' })
    await v.ask(page, 'search for report')
    await expect(searchBox).toHaveValue('report')
    await expect(v.send(page)).toBeVisible(slowly)
    await expect(reply(page).getByRole('group')).toHaveCount(0)
    await v.ask(page, 'research policy')
    await expect(step(page, searched, 3)).toBeVisible(slowly)
    await expect(v.send(page)).toBeVisible(slowly)
    await expect(searchBox).toHaveValue('report')
    await expect(v.workspace(page).getByRole('alert')).toHaveCount(0)
    await shot(page, '5-workspace-still-report')
  })

  await record('6-stopped-mid-step', async (page) => {
    v.setFlag('.assistant-slow')
    await v.ask(page, 'research policy')
    await expect(running(step(page, 'Searching for "policy"'))).toBeVisible(slowly)
    await v.chat(page).getByRole('button', { name: 'Stop' }).click()
    await expect(reply(page).getByText('Stopped')).toBeVisible()
    await expect(step(page, 'Searching for "policy"')).toBeVisible()
    await expect(running(reply(page))).toHaveCount(0)
    await page.waitForTimeout(2000)
    await expect(running(reply(page))).toHaveCount(0)
    await expect(step(page, searched)).toHaveCount(0)
    v.clearFlag('.assistant-slow')
    await shot(page, '6-stopped')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
