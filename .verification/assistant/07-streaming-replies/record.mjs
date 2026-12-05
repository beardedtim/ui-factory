// Records the browser-visible Manual Test Steps 1-5 of assistant ticket 07. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/07-streaming-replies/record.mjs
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)
const stop = (page) => v.chat(page).getByRole('button', { name: 'Stop' })
const reply = (page) => v.messages(page).nth(1)
const query = (page) => v.workspace(page).getByRole('searchbox', { name: 'Search' })

// Records every distinct text the reply showed, so the steps can check it grew a few words at a time.
const watchReply = (page) =>
  page.evaluate(() => {
    window.__seen = []
    const list = document.querySelector('[aria-label="Messages"]')
    new MutationObserver(() => {
      const text = list.querySelectorAll('li')[1]?.textContent
      if (text && window.__seen.at(-1) !== text) window.__seen.push(text)
    }).observe(list, { subtree: true, childList: true, characterData: true })
  })

try {
  await record('1-text-streams-in', async (page) => {
    v.setFlag('.assistant-slow')
    await watchReply(page)
    await v.ask(page, 'hello')
    await expect(stop(page)).toBeVisible()
    await expect(reply(page)).toHaveText('I can search the documents for ')
    await expect(stop(page)).toBeVisible()
    await shot(page, '1a-part-of-reply-with-stop')
    await expect(reply(page)).toHaveText(v.defaultReply)
    await expect(v.send(page)).toBeVisible()
    await shot(page, '1b-complete')
    const seen = await page.evaluate(() => window.__seen)
    if (seen.length < 3) throw new Error(`Reply did not grow in steps: ${JSON.stringify(seen)}`)
    console.log(`1: the reply showed ${JSON.stringify(seen)}`)
  })

  await record('2-workspace-mid-reply', async (page) => {
    v.setFlag('.assistant-slow')
    await v.ask(page, 'search for policy')
    await expect(query(page)).toHaveValue('policy')
    await expect(v.workspace(page).getByRole('listitem')).toHaveCount(5)
    const mid = await reply(page).innerText()
    if (mid === 'I found 5 documents for "policy".') throw new Error('Reply was already complete when the Workspace showed')
    await expect(stop(page)).toBeVisible()
    await shot(page, '2-workspace-before-reply-finishes')
    console.log(`2: Workspace showed "policy" while the reply read "${mid}"`)
    await expect(reply(page)).toHaveText('I found 5 documents for "policy".')
  })

  await record('3-stop', async (page) => {
    v.setFlag('.assistant-slow')
    await v.ask(page, 'hello')
    await expect(reply(page)).toContainText('I can search')
    await stop(page).click()
    await expect(reply(page)).toContainText('Stopped')
    await expect(v.send(page)).toBeVisible()
    const stopped = await reply(page).innerText()
    await page.waitForTimeout(1500)
    const later = await reply(page).innerText()
    if (later !== stopped) throw new Error(`The stopped reply changed: "${stopped}" → "${later}"`)
    await shot(page, '3-stopped')
    console.log(`3: stopped reply reads "${stopped.replace('\n', ' | ')}"`)
  })

  await record(
    '4-dropped-then-retry',
    async (page) => {
      v.clearFlag('.assistant-slow')
      v.setFlag('.assistant-drops')
      await v.ask(page, 'hello')
      await expect(reply(page)).toContainText('Response interrupted')
      await expect(reply(page)).toContainText('I can search')
      await expect(v.chat(page).getByRole('button', { name: 'Retry' })).toBeVisible()
      await shot(page, '4a-interrupted')
      v.clearFlag('.assistant-drops')
      await v.chat(page).getByRole('button', { name: 'Retry' }).click()
      await expect(v.messages(page)).toHaveText(['hello', v.defaultReply])
      await shot(page, '4b-after-retry')
    },
  )

  await record('5-fast-again', async (page) => {
    v.clearFlag('.assistant-slow')
    const start = Date.now()
    await v.ask(page, 'hello')
    await expect(v.messages(page)).toHaveText(['hello', v.defaultReply])
    const ms = Date.now() - start
    if (ms > 1000) throw new Error(`Reply took ${ms} ms without the slow flag`)
    console.log(`5: reply took ${ms} ms`)
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
