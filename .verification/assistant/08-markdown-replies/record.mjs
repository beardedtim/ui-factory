// Records the browser-visible Manual Test Steps 1-5 of assistant ticket 08. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/08-markdown-replies/record.mjs
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const reply = (page) => v.messages(page).nth(1)

// Records every distinct text the reply showed while streaming.
const watchReply = (page) =>
  page.evaluate(() => {
    window.__seen = []
    const list = document.querySelector('[aria-label="Messages"]')
    new MutationObserver(() => {
      const text = list.querySelectorAll(':scope > li')[1]?.textContent
      if (text && window.__seen.at(-1) !== text) window.__seen.push(text)
    }).observe(list, { subtree: true, childList: true, characterData: true })
  })

async function expectFormatted(page) {
  const r = reply(page)
  await expect(r.getByRole('heading', { level: 1, name: 'Formatting sample' })).toBeVisible()
  await expect(r.locator('strong', { hasText: 'bold text' })).toBeVisible()
  await expect(r.locator('em', { hasText: 'italic text' })).toBeVisible()
  await expect(r.locator('ul > li')).toHaveText(['First bullet', 'Second bullet'])
  await expect(r.locator('ol > li')).toHaveText(['First step', 'Second step'])
  await expect(r.locator(':not(pre) > code', { hasText: 'inline code' })).toBeVisible()
  await expect(r.locator('pre code')).toContainText("const greeting = 'hello'")
  await expect(r.getByRole('table').getByRole('columnheader')).toHaveText(['Element', 'Written as'])
  await expect(r.getByRole('link', { name: 'CommonMark help' })).toBeVisible()
  const raw = await r.innerText()
  if (/\*\*|`|\| ---|\]\(/.test(raw)) throw new Error(`Raw markdown left in the reply:\n${raw}`)
}

try {
  await record('1-2-formatting-and-link', async (page, context) => {
    // Step 1
    await v.ask(page, 'show me formatting')
    await expectFormatted(page)
    await shot(page, '1-formatted')
    // Step 2
    const link = reply(page).getByRole('link', { name: 'CommonMark help' })
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', /noopener/)
    const [tab] = await Promise.all([context.waitForEvent('page'), link.click()])
    await tab.waitForLoadState('domcontentloaded').catch(() => {})
    console.log(`2: the link opened a new tab at ${tab.url()}; the chat stayed at ${page.url()}`)
    if (!tab.url().startsWith('https://commonmark.org/help')) throw new Error(`New tab at ${tab.url()}`)
    await expect(page).toHaveURL(/\/assistant/)
    await tab.close()
  })

  await record('3-html-is-text', async (page) => {
    let dialogs = 0
    page.on('dialog', (d) => (dialogs++, d.dismiss()))
    await v.ask(page, 'show me html')
    await expect(reply(page)).toContainText('<b>bold</b><script>alert(1)</script>')
    await expect(reply(page).locator('b, script')).toHaveCount(0)
    await page.waitForTimeout(500)
    if (dialogs) throw new Error('An alert ran')
    await shot(page, '3-html-as-text')
  })

  await record('4-formatted-while-streaming', async (page) => {
    v.setFlag('.assistant-slow')
    await watchReply(page)
    await v.ask(page, 'show me formatting')
    await expect(reply(page).getByRole('table')).toBeVisible({ timeout: 30000 })
    await expect(v.send(page)).toBeVisible({ timeout: 30000 })
    v.clearFlag('.assistant-slow')
    await expectFormatted(page)
    const seen = await page.evaluate(() => window.__seen)
    const raw = seen.filter((t) => /\*|`|\||#|\]\(/.test(t))
    if (seen.length < 5) throw new Error(`Reply did not stream: ${seen.length} states`)
    if (raw.length) throw new Error(`Raw markdown flashed up:\n${raw.join('\n---\n')}`)
    console.log(`4: ${seen.length} states while streaming, none with raw markdown symbols`)
    await shot(page, '4-after-streaming')
  })

  await record('5-own-message-plain', async (page) => {
    await v.ask(page, '**not bold**')
    await expect(v.messages(page).first()).toHaveText('**not bold**')
    await expect(v.messages(page).first().locator('strong')).toHaveCount(0)
    await shot(page, '5-not-bold')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
