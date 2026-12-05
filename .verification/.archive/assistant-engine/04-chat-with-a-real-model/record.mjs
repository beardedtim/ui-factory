// Records the browser-visible Manual Test Steps 2-9 of assistant-engine ticket 04 against the real Ollama engine. Needs
// Ollama running at http://localhost:11434 with gemma4:12b pulled, and journalctl access to its service log (for Stop).
// Run from the repo root, with nothing else on ports 3100 or 11500 and no other dev server of this checkout:
//   node .verification/assistant-engine/04-chat-with-a-real-model/record.mjs
import { execFileSync, spawn } from 'node:child_process'
import { createServer, request as httpRequest } from 'node:http'
import * as v from '../../assistant/lib.mjs'
const { expect } = v

// Recorded with gemma4:12b, which thinks (step 2 expects Thinking); the default model, ministral-3:14b, does not.
const model = { OLLAMA_MODEL: 'gemma4:12b' }
const dir = new URL('.', import.meta.url).pathname
const { record, finish, shot } = v.recorder(dir)
// A real model is slow: loading it, thinking, then answering.
const slowly = { timeout: 180000 }
const reply = (page, turn) => v.messages(page).nth(turn * 2 + 1)
const part = (page, turn, title) => reply(page, turn).getByRole('group', { name: title, exact: true })
const retry = (page) => v.chat(page).getByRole('button', { name: 'Retry' })
const failed = (page) => v.chat(page).getByText('Something went wrong, try again')
// The browser's own console errors for a request that fails, or a stream that breaks, on purpose.
const failing = { allowedErrors: /status of 500|ERR_INCOMPLETE_CHUNKED_ENCODING/ }

// The app's dev server (the `vite dev` that `task dev` runs) on port 3100, with these settings, its log kept.
async function startServer(env) {
  v.flags.forEach(v.clearFlag)
  // Only the settings given here: none inherited from the shell.
  const inherited = { ...process.env }
  for (const setting of ['ASSISTANT_ENGINE', 'OLLAMA_URL', 'OLLAMA_MODEL']) delete inherited[setting]
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
    env: { ...inherited, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const log = []
  const keep = (data) => log.push(...String(data).split('\n').filter(Boolean))
  server.stderr.on('data', keep)
  await new Promise((resolve) => server.stdout.on('data', (data) => (keep(data), String(data).includes('ready') && resolve())))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  const settings = Object.entries(env).map(([name, value]) => `${name}=${value}`).join(' ') || 'no engine setting'
  console.log(`-- dev server with ${settings}`)
  return {
    // The lines of its log that name the Assistant.
    assistantLog: () => log.filter((line) => line.startsWith('Assistant ')),
    stop: async () => (server.kill(), await exited),
  }
}

// What each Reply shows, part by part, in order: Thinking's title, or the text.
const timelines = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[aria-label="Messages"] > li')]
      .filter((_, index) => index % 2 === 1)
      .map((reply) =>
        [...(reply.firstElementChild?.children ?? [])].map((part) =>
          part.getAttribute('role') === 'group'
            ? `[${part.getAttribute('aria-label')}${part.querySelector('[aria-expanded="true"]') ? ', expanded' : ''}]`
            : `[text] ${part.textContent}`,
        ),
      ),
  )
const logTimelines = (label, replies) =>
  console.log(`${label}:\n${replies.map((parts, i) => `   Reply ${i + 1}: ${parts.join(' | ')}`).join('\n')}`)

// Asks a Question and waits until its Reply is complete, when Stop gives way to Send.
async function asked(page, question) {
  const count = await v.messages(page).count()
  await v.ask(page, question)
  await expect(v.messages(page)).toHaveCount(count + 2, slowly)
  await expect(v.send(page)).toBeVisible(slowly)
}

// A stand-in for Ollama breaking mid-Reply: it passes requests on to the real Ollama, and breaks each answer's
// connection a second after the model's answer (not its thinking) begins.
function breakingOllama(port) {
  const proxy = createServer((incoming, outgoing) => {
    const upstream = httpRequest(
      { host: 'localhost', port: 11434, path: incoming.url, method: incoming.method, headers: incoming.headers },
      (answer) => {
        outgoing.writeHead(answer.statusCode, answer.headers)
        const answering = (data) => {
          if (!/"content":"[^"]/.test(String(data))) return
          answer.off('data', answering)
          setTimeout(() => (upstream.destroy(), outgoing.destroy()), 1000)
        }
        answer.on('data', answering)
        answer.pipe(outgoing)
      },
    )
    incoming.pipe(upstream)
  })
  return new Promise((resolve) => proxy.listen(port, () => resolve({ stop: () => proxy.close() })))
}

// Ollama's own service log since this time, the lines where it cancels a task.
const ollamaCancels = (since) =>
  execFileSync('journalctl', ['-u', 'ollama', '--since', since, '--no-pager', '-o', 'short-iso'], { encoding: 'utf8' })
    .split('\n')
    .filter((line) => /cancel task|client closing|aborting/.test(line))
// The time now, as journalctl reads it: local time, to the second.
const now = () => new Date().toLocaleString('sv-SE')

let server
let breaking
let address
let live

try {
  server = await startServer({ ASSISTANT_ENGINE: 'ollama', ...model })

  await record('1-haiku-with-thinking', async (page) => {
    await v.ask(page, 'write a haiku about documents')
    await expect(part(page, 0, 'Thinking…')).toBeVisible(slowly)
    await expect(part(page, 0, 'Thinking…')).not.toBeEmpty()
    await page.waitForTimeout(400)
    await shot(page, '1a-thinking')
    await expect(part(page, 0, 'Thought')).toBeVisible(slowly)
    await expect(v.send(page)).toBeVisible(slowly)
    address = new URL(page.url()).pathname
    const [haiku] = await timelines(page)
    logTimelines('1: the haiku', [haiku])
    if (haiku[0] !== '[Thought]' || !haiku[1]?.startsWith('[text] ')) throw new Error('Expected Thought, then text')
    await shot(page, '1b-haiku')
  })

  await record(
    '2-remembers-the-name',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(2, slowly)
      await asked(page, 'my name is Sam')
      await asked(page, 'what is my name?')
      await expect(reply(page, 2)).toContainText('Sam')
      live = await timelines(page)
      logTimelines('2: live', live)
      await shot(page, '2-sam')
    },
    { path: address },
  )

  await record(
    '3-reload',
    async (page) => {
      await expect(v.messages(page)).toHaveCount(6, slowly)
      await page.waitForTimeout(800)
      await v.open(page, address)
      await expect(v.messages(page)).toHaveCount(6, slowly)
      const reloaded = await timelines(page)
      logTimelines('3: after reload', reloaded)
      if (JSON.stringify(reloaded) !== JSON.stringify(live)) throw new Error('Reloaded timelines differ from live')
      await page.getByRole('list', { name: 'Messages' }).evaluate((element) => (element.scrollTop = 0))
      await shot(page, '3a-reloaded')
      await part(page, 0, 'Thought').getByRole('button').click()
      await expect(part(page, 0, 'Thought')).not.toHaveText('Thought')
      await page.getByRole('list', { name: 'Messages' }).evaluate((element) => (element.scrollTop = 0))
      await shot(page, '3b-thought-expanded')
    },
    { path: address },
  )

  await record('4-stop', async (page) => {
    await v.ask(page, 'write 500 words about filing')
    await expect(reply(page, 0).locator('> div > :not([role="group"])').first()).not.toBeEmpty(slowly)
    const stoppedAt = now()
    await v.chat(page).getByRole('button', { name: 'Stop' }).click()
    await expect(reply(page, 0).getByText('Stopped')).toBeVisible()
    await shot(page, '4-stopped')
    await page.waitForTimeout(1500)
    const cancels = ollamaCancels(stoppedAt)
    console.log(`4: Ollama's log after Stop (${stoppedAt}):\n${cancels.map((line) => `   ${line}`).join('\n')}`)
    if (cancels.length === 0) throw new Error('Ollama did not cancel the task')
  })

  await record('5-fails-flag', async (page) => {
    v.setFlag('.assistant-fails')
    await v.ask(page, 'hello')
    await expect(failed(page)).toBeVisible()
    await expect(retry(page)).toBeVisible()
    v.clearFlag('.assistant-fails')
    await shot(page, '5-fails-flag')
  }, failing)
  await server.stop()

  breaking = await breakingOllama(11500)
  server = await startServer({ ASSISTANT_ENGINE: 'ollama', ...model, OLLAMA_URL: 'http://localhost:11500' })
  await record('6-ollama-breaks-mid-reply', async (page) => {
    await v.ask(page, 'write 500 words about filing')
    await expect(reply(page, 0).getByText('Response interrupted')).toBeVisible(slowly)
    await expect(retry(page)).toBeVisible()
    logTimelines('6: interrupted', await timelines(page))
    await shot(page, '6-interrupted')
  }, failing)
  console.log(`6: server log:\n${server.assistantLog().map((line) => `   ${line}`).join('\n')}`)
  await server.stop()
  breaking.stop()

  server = await startServer({ ASSISTANT_ENGINE: 'ollama', ...model, OLLAMA_URL: 'http://localhost:11999' })
  await record('7-ollama-not-reachable', async (page) => {
    await v.ask(page, 'hello')
    await expect(failed(page)).toBeVisible(slowly)
    await expect(retry(page)).toBeVisible()
    await shot(page, '7-not-reachable')
  }, failing)
  console.log(`7: server log:\n${server.assistantLog().map((line) => `   ${line}`).join('\n')}`)
  await server.stop()

  server = await startServer({ ASSISTANT_ENGINE: 'ollama', OLLAMA_MODEL: 'not-a-model' })
  await record('8-model-not-pulled', async (page) => {
    await v.ask(page, 'hello')
    await expect(failed(page)).toBeVisible(slowly)
    await expect(retry(page)).toBeVisible()
    await shot(page, '8-model-not-pulled')
  }, failing)
  console.log(`8: server log:\n${server.assistantLog().map((line) => `   ${line}`).join('\n')}`)
  await server.stop()

  server = await startServer({})
  await record('9-script-by-default', async (page) => {
    await asked(page, 'hello')
    await expect(v.messages(page)).toHaveText(['hello', v.defaultReply])
    await shot(page, '9-scripted-hello')
  })
} finally {
  v.flags.forEach(v.clearFlag)
  breaking?.stop()
  await server?.stop()
}
process.exit(await finish())
