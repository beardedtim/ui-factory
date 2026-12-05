// Records the browser-visible Manual Test Steps 1-8 of assistant ticket 01. Run from the repo root, with nothing
// else on port 3100:  node .verification/assistant/01-ask-the-assistant/record.mjs
import * as v from '../lib.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const server = await v.startServer()
const { record, finish, shot } = v.recorder(dir)

try {
  await record('1-2-layout-and-workspace', async (page) => {
    await expect(v.history(page)).toContainText('No conversations yet')
    await expect(v.box(page)).toHaveValue('')
    await expect(v.send(page)).toBeDisabled()
    await expect(v.workspaceToggle(page)).toHaveAttribute('aria-expanded', 'false')
    await shot(page, '1-layout')
    await v.workspaceToggle(page).click()
    await expect(v.workspace(page)).toContainText('Nothing in the Workspace yet')
    await shot(page, '2a-workspace-expanded')
    const before = (await v.chat(page).boundingBox()).width
    const h = await page.getByRole('separator').boundingBox()
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
    await page.mouse.down()
    await page.mouse.move(h.x - 200, h.y + h.height / 2, { steps: 15 })
    await page.mouse.up()
    await expect.poll(async () => (await v.chat(page).boundingBox()).width).toBeLessThan(before - 150)
    await shot(page, '2b-resized')
    await v.workspaceToggle(page).click()
    await expect(page.getByText('Nothing in the Workspace yet')).toBeHidden()
  })

  await record('3-5-ask-and-network', async (page) => {
    const events = []
    page.on('response', async (r) => {
      if (r.request().method() === 'POST' && r.url().includes('/api/assistant'))
        events.push({ type: r.headers()['content-type'], body: await r.text() })
    })
    await v.ask(page, 'hello')
    await expect(v.messages(page)).toHaveText(['hello', v.defaultReply])
    await shot(page, '3-hello')
    await v.ask(page, 'hi again')
    await expect(v.messages(page)).toHaveText(['hello', v.defaultReply, 'hi again', v.defaultReply])
    await shot(page, '4-hi-again')
    await expect.poll(() => events.length).toBe(2)
    for (const e of events) {
      if (!e.type.startsWith('text/event-stream')) throw new Error(`Response type ${e.type}`)
      for (const t of ['message.start', 'text.delta', 'message.end'])
        if (!e.body.includes(`event: ${t}`)) throw new Error(`No ${t} in ${e.body}`)
    }
    console.log(`5: response is ${events[0].type}, body:\n${events[0].body}`)
  })

  await record(
    '6-7-fail-then-retry',
    async (page) => {
      v.setFlag('.assistant-fails')
      await v.ask(page, 'hello')
      await expect(v.chat(page)).toContainText('Something went wrong, try again')
      await expect(v.messages(page).filter({ hasText: /^hello$/ })).toHaveCount(1)
      await shot(page, '6-failed')
      v.clearFlag('.assistant-fails')
      // Since ticket 05, History fails too and has its own Retry; this is the chat's.
      await v.chat(page).getByRole('button', { name: 'Retry' }).click()
      await expect(v.messages(page)).toHaveText(['hello', v.defaultReply])
      await shot(page, '7-after-retry')
    },
    { allowedErrors: /500|Failed to load/ },
  )

  await record('8-slow', async (page) => {
    v.setFlag('.assistant-slow')
    const start = Date.now()
    await v.ask(page, 'hello')
    await expect(v.chat(page).getByRole('status')).toHaveText('Assistant is thinking…')
    // Since ticket 07, Stop takes Send's place while the reply is pending, and the flag slows each event.
    await expect(v.chat(page).getByRole('button', { name: 'Stop' })).toBeVisible()
    await shot(page, '8-thinking')
    await expect(v.messages(page)).toHaveText(['hello', v.defaultReply], { timeout: 6000 })
    await expect(v.send(page)).toBeVisible()
    const ms = Date.now() - start
    if (ms < 1500) throw new Error(`Reply took only ${ms} ms`)
    console.log(`8: reply took ${ms} ms`)
    v.clearFlag('.assistant-slow')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  await server.stop()
}
process.exit(await finish())
