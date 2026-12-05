// Records the browser-visible Manual Test Steps 1-4 of assistant-engine ticket 02. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant-engine/02-assistant-shows-its-thinking/record.mjs
import * as v from '../../assistant/lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const reply = (page) => v.messages(page).nth(1)
const part = (page, title) => reply(page).getByRole('group', { name: title, exact: true })
const running = (locator) => locator.getByRole('status', { name: 'Running' })
const firstThoughts =
  'The user wants me to think before I answer. I should look up the policies first, then say which matters most.'
const secondThoughts = 'Which of them is closest? Annual Leave Policy comes first, so I will name that one.'
const searched = 'Searched for "policy" · 5 documents'
const slowly = { timeout: 20000 }

// Records the Reply's parts each time they change: Thinking and Steps as their title, marked while they spin, text as
// its text.
const watchParts = (page) =>
  page.evaluate(() => {
    window.__seen = []
    const list = document.querySelector('[aria-label="Messages"]')
    new MutationObserver(() => {
      const timeline = list.querySelectorAll(':scope > li')[1]?.firstElementChild
      const parts = [...(timeline?.children ?? [])].map((part) =>
        part.getAttribute('role') === 'group'
          ? `[${part.getAttribute('aria-label')}]${part.querySelector('[role=status]') ? ' (spinner)' : ''}`
          : `[text] ${part.textContent}`,
      )
      const key = JSON.stringify(parts)
      if (parts.length && JSON.stringify(window.__seen.at(-1)) !== key) window.__seen.push(parts)
    }).observe(list, { subtree: true, childList: true, characterData: true, attributes: true })
  })

try {
  await record('1-thinking-streams-and-collapses', async (page) => {
    v.setFlag('.assistant-slow')
    await watchParts(page)
    await v.ask(page, 'think first')
    await expect(running(part(page, 'Thinking…'))).toBeVisible(slowly)
    await expect(part(page, 'Thinking…')).toContainText('I should look up', slowly)
    await shot(page, '1a-thinking-open-with-spinner')
    await expect(part(page, 'Searching for "policy"')).toBeVisible(slowly)
    await expect(part(page, 'Thought').getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    await expect(reply(page).getByText(firstThoughts)).toHaveCount(0)
    await shot(page, '1b-thought-collapsed-as-step-runs')
    await expect(part(page, 'Thinking…')).toContainText('Which of them', slowly)
    await shot(page, '1c-thinking-again')
    await expect(v.send(page)).toBeVisible(slowly)
    v.clearFlag('.assistant-slow')
    await expect(running(reply(page))).toHaveCount(0)
    await shot(page, '1d-complete')
    const seen = await page.evaluate(() => window.__seen)
    console.log(`1: the reply's parts as they arrived:\n${seen.map((parts) => `   ${parts.join(' | ')}`).join('\n')}`)
    const last = seen.at(-1).map((p) => p.split(']')[0] + ']')
    const expected = ['[Thought]', `[${searched}]`, '[text]', '[Thought]', '[text]']
    if (JSON.stringify(last) !== JSON.stringify(expected)) throw new Error(`Expected ${expected}; got ${last}`)
    const top = async (locator) => (await locator.boundingBox()).y
    const [first, second] = await part(page, 'Thought').all()
    const tops = [
      await top(first),
      await top(part(page, searched)),
      await top(reply(page).getByText('I found 5 documents')),
      await top(second),
      await top(reply(page).getByText('The closest is')),
    ]
    if (tops.some((y, i) => i > 0 && y <= tops[i - 1])) throw new Error(`Parts not each below the last: ${tops}`)
  })

  await record('2-reading-the-thinking', async (page) => {
    await v.ask(page, 'think first')
    await expect(v.send(page)).toBeVisible(slowly)
    const [first, second] = await part(page, 'Thought').all()
    await page.waitForTimeout(500)
    await first.getByRole('button').click()
    await expect(first).toContainText(firstThoughts)
    await expect(first.getByRole('button')).toHaveAttribute('aria-expanded', 'true')
    await second.getByRole('button').click()
    await expect(second).toContainText(secondThoughts)
    await page.waitForTimeout(300) // the chevrons' turn down, 0.15 seconds
    await shot(page, '2a-expanded')
    await page.waitForTimeout(800)
    await first.getByRole('button').click()
    await second.getByRole('button').click()
    await expect(reply(page).getByText(firstThoughts)).toHaveCount(0)
    await expect(reply(page).getByText(secondThoughts)).toHaveCount(0)
    await page.waitForTimeout(300)
    await shot(page, '2b-collapsed')
  })

  await record('3-stopped-while-thinking', async (page) => {
    v.setFlag('.assistant-slow')
    await v.ask(page, 'think first')
    await expect(part(page, 'Thinking…')).toContainText('The user wants', slowly)
    await v.chat(page).getByRole('button', { name: 'Stop' }).click()
    v.clearFlag('.assistant-slow')
    await expect(reply(page).getByText('Stopped')).toBeVisible()
    await expect(running(reply(page))).toHaveCount(0)
    await page.waitForTimeout(2000)
    await expect(running(reply(page))).toHaveCount(0)
    await expect(part(page, 'Searching for "policy"')).toHaveCount(0)
    await shot(page, '3a-stopped')
    await part(page, 'Thought').getByRole('button').click()
    await expect(part(page, 'Thought')).toContainText('The user wants')
    await page.waitForTimeout(300)
    await shot(page, '3b-stopped-thinking-kept')
  })

  await record('4-no-thinking', async (page) => {
    await v.ask(page, 'hello')
    await expect(reply(page)).toHaveText(v.defaultReply, slowly)
    await expect(reply(page).getByRole('group')).toHaveCount(0)
    await shot(page, '4-hello-no-thinking')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
