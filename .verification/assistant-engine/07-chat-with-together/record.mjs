// Records the browser-visible behaviour of the Together engine (assistant-engine ticket 07) against a FAKE Together on
// localhost (fakeTogether.mjs), with a dummy key: it never calls Together, and spends nothing. The live steps are the
// developer's (MANUAL_TEST_STEPS.md). Run from the repo root, with nothing else on ports 3100 or 11600 and no other dev
// server of this checkout:
//   node .verification/assistant-engine/07-chat-with-together/record.mjs
import { existsSync } from 'node:fs'
import * as v from '../../assistant/lib.mjs'
import { fakeTogether } from './fakeTogether.mjs'
const { expect } = v

const dir = new URL('.', import.meta.url).pathname
const { record, finish, shot } = v.recorder(dir)
const dummyKey = 'dummy-key-not-real'
const reply = (page, turn) => v.messages(page).nth(turn * 2 + 1)
const part = (page, turn, title) => reply(page, turn).getByRole('group', { name: title, exact: true })
const retry = (page) => v.chat(page).getByRole('button', { name: 'Retry' })
const failed = (page) => v.chat(page).getByText('Something went wrong, try again')
const failing = { allowedErrors: /status of 500|ERR_INCOMPLETE_CHUNKED_ENCODING/ }

// Asks a Question and waits until its Reply is complete, when Stop gives way to Send.
async function asked(page, question) {
  const count = await v.messages(page).count()
  await v.ask(page, question)
  await expect(v.messages(page)).toHaveCount(count + 2)
  await expect(v.send(page)).toBeVisible()
}

// The app's dev server (the `vite dev` that `task dev` runs) on port 3100, with only these settings, its log kept.
async function startServer(env) {
  if (['.env', '.env.local', '.env.development.local'].some(existsSync))
    throw new Error('Run this where no .env, .env.local or .env.development.local exists: Vite would load them')
  v.flags.forEach(v.clearFlag)
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('TOGETHER_') && name !== 'ASSISTANT_ENGINE'),
  )
  const { spawn } = await import('node:child_process')
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', '3100', '--strictPort'], {
    env: { ...inherited, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const log = []
  const keep = (data) => log.push(...String(data).split('\n').filter(Boolean))
  server.stderr.on('data', keep)
  await new Promise((resolve) => server.stdout.on('data', (data) => (keep(data), String(data).includes('ready') && resolve())))
  const exited = new Promise((resolve) => server.on('exit', resolve))
  const settings = Object.entries(env).map(([name, value]) => `${name}=${value}`).join(' ')
  console.log(`-- dev server with ${settings}`)
  return {
    // The lines of its log that name the Assistant or Together.
    assistantLog: () => log.filter((line) => /^(Assistant|Together) /.test(line)),
    wholeLog: () => log.join('\n'),
    stop: async () => (server.kill(), await exited),
  }
}
const printLog = (step, server) =>
  console.log(`${step}: server log:\n${server.assistantLog().map((line) => `   ${line}`).join('\n')}`)

const together = await fakeTogether(11600)
const live = { ASSISTANT_ENGINE: 'together', TOGETHER_URL: together.url, TOGETHER_API_KEY: dummyKey }
let server

try {
  server = await startServer(live)

  await record('1-haiku-with-thinking', async (page) => {
    await v.ask(page, 'write a haiku about documents')
    await expect(part(page, 0, 'Thinking…')).toBeVisible()
    await page.waitForTimeout(150)
    await shot(page, '1a-thinking')
    await expect(part(page, 0, 'Thought')).toBeVisible()
    await expect(v.send(page)).toBeVisible()
    await expect(reply(page, 0)).toContainText('the archive breathes slow.')
    await shot(page, '1b-haiku')
  })
  printLog('1', server)
  const [first] = together.requests
  console.log(`1: Together was asked for ${first.model} with ${first.authorization}, max_tokens ${first.max_tokens}`)

  await record('2-looks-up-shows-and-remembers', async (page) => {
    await asked(page, 'what does our travel policy say?')
    await expect(reply(page, 0).getByRole('group', { name: /^Searched for "travel"/ })).toBeVisible()
    await expect(reply(page, 0)).toContainText('Travel Guidelines')
    await shot(page, '2a-lookup')
    await asked(page, 'show me the reports')
    await expect(v.workspace(page).getByRole('searchbox', { name: 'Search' })).toHaveValue('report')
    await expect(v.workspace(page)).toContainText('Annual Report 2025')
    await shot(page, '2b-search-shown')
    await asked(page, 'which of those is newest?')
    await expect(reply(page, 2)).toHaveText('The newest is the Annual Report 2025.')
    await shot(page, '2c-newest')
  })

  await record('3-stop', async (page) => {
    await v.ask(page, 'write 500 words about filing')
    await expect(reply(page, 0)).toContainText('more filing')
    await v.chat(page).getByRole('button', { name: 'Stop' }).click()
    await expect(reply(page, 0).getByText('Stopped')).toBeVisible()
    await shot(page, '3-stopped')
    await expect.poll(() => together.requests.at(-1).cancelled).toBe(true)
    console.log('3: the fake Together saw its request cancelled')
  })

  await record('4-fails-flag', async (page) => {
    const before = together.requests.length
    v.setFlag('.assistant-fails')
    await v.ask(page, 'hello')
    await expect(failed(page)).toBeVisible()
    await expect(retry(page)).toBeVisible()
    v.clearFlag('.assistant-fails')
    await shot(page, '4-fails-flag')
    if (together.requests.length !== before) throw new Error('Together was called despite .assistant-fails')
    console.log('4: Together was not called')
  }, failing)

  await record('5-breaks-mid-reply', async (page) => {
    await v.ask(page, 'break, please')
    await expect(reply(page, 0).getByText('Response interrupted')).toBeVisible()
    await expect(retry(page)).toBeVisible()
    await shot(page, '5-interrupted')
  }, failing)
  printLog('5', server)
  await server.stop()

  server = await startServer({ ...live, TOGETHER_MAX_TOKENS: '20' })
  await record('6-token-cap', async (page) => {
    await asked(page, 'write 500 words about filing')
    await expect(reply(page, 0)).toHaveText('Filing is the quiet art of')
    await shot(page, '6-capped')
  })
  printLog('6', server)
  await server.stop()

  server = await startServer({ ...live, TOGETHER_MODEL: 'not-a-model' })
  await record('7-together-refuses', async (page) => {
    await v.ask(page, 'hello')
    await expect(failed(page)).toBeVisible()
    await expect(retry(page)).toBeVisible()
    await shot(page, '7-refused')
  }, failing)
  printLog('7', server)
  if (server.wholeLog().includes(dummyKey)) throw new Error('The server log contains the key')
  console.log('7: the server log does not contain the key')
  await server.stop()

  server = await startServer({ ASSISTANT_ENGINE: 'together', TOGETHER_URL: together.url })
  await record('8-no-key', async (page) => {
    const before = together.requests.length
    await v.ask(page, 'hello')
    await expect(failed(page)).toBeVisible()
    await expect(retry(page)).toBeVisible()
    await shot(page, '8-no-key')
    if (together.requests.length !== before) throw new Error('Together was called without a key')
  }, failing)
  printLog('8', server)
} finally {
  v.flags.forEach(v.clearFlag)
  await server?.stop()
  together.stop()
}
process.exit(await finish())
