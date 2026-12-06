import { execFile, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { devPaces } from './src/shell/devSwitches.logic'

const repo = import.meta.dirname

// The server a build makes, as `vite preview` starts it: it answers each request.
type BuiltServer = { fetch: (request: Request) => Promise<Response> }

// A build of a copy of this project: where it is, whether it built, and what it said.
type Build = { root: string; built: boolean; said: string }

// The shell's settings: a built server adds its build's settings to process.env, which the next test must not see.
const shell = { ...process.env }

const roots: string[] = []
const running: Server[] = []
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  for (const name of Object.keys(process.env)) if (!(name in shell)) delete process.env[name]
})
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
  for (const server of running) {
    server.closeAllConnections()
    server.close()
  }
})

// `vite build --mode <mode>` in a copy of this project's root with these env files, so as never to touch this
// checkout's env files, its dist/, or the route tree a build writes into src/.
async function built(mode: string, envFiles: Record<string, string>): Promise<Build> {
  const root = mkdtempSync(join(tmpdir(), 'build-mode-'))
  roots.push(root)
  cpSync(join(repo, 'src'), join(root, 'src'), { recursive: true })
  for (const linked of ['node_modules', 'public', 'package.json']) symlinkSync(join(repo, linked), join(root, linked))
  for (const [name, text] of Object.entries(envFiles)) writeFileSync(join(root, name), text)
  const vite = join(repo, 'node_modules/.bin/vite')
  return new Promise((resolve) =>
    execFile(vite, ['build', '--mode', mode, '--config', join(repo, 'vite.config.ts')], { cwd: root }, (error, out, err) =>
      resolve({ root, built: !error, said: out + err }),
    ),
  )
}

// The server that build made, started afresh: each start loads its own copy, so it reads the settings as they are now.
let starts = 0
async function started({ root }: Build): Promise<BuiltServer> {
  const copy = join(root, 'dist', `server-${++starts}`)
  cpSync(join(root, 'dist/server'), copy, { recursive: true })
  return (await import(join(copy, 'server.js'))).default
}

// The files of the server that build made that hold this text, by their paths in dist/server.
const serverFilesWith = ({ root }: Build, text: string): string[] =>
  readdirSync(join(root, 'dist/server'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && readFileSync(join(entry.parentPath, entry.name), 'utf8').includes(text))
    .map((entry) => join(entry.parentPath, entry.name).slice(join(root, 'dist/server/').length))

// Asks a Question of the server and gives back its answer: its status, the Reply's Event stream as it came, and the
// Reply's text, from its text.delta Events.
const ask = async (server: BuiltServer, question: string, headers: Record<string, string> = {}) => {
  const response = await server.fetch(
    new Request('http://app/api/assistant/questions', { method: 'POST', body: JSON.stringify({ question }), headers }),
  )
  const events = await response.text()
  const text = [...events.matchAll(/^event: text\.delta\ndata: (.*)$/gm)].map(([, data]) => JSON.parse(data).text).join('')
  return { status: response.status, events, text }
}

// Every Dev switch on, by its env var, as the server starts.
function everyDevSwitchOn() {
  for (const name of ['SEARCH_FAILS', 'SEARCH_SLOW', 'ASSISTANT_FAILS', 'ASSISTANT_SLOW', 'ASSISTANT_DROPS', 'DOCUMENTS_FAILS'])
    vi.stubEnv(name, '1')
}

// A request's own Dev switches, every one on, as an end-to-end test's browser sends them.
const everyDevSwitchCookie = {
  cookie: ['search.fails', 'search.slow', 'assistant.fails', 'assistant.slow', 'assistant.drops']
    .map((name) => `dev-switch.${name}=on`)
    .join('; '),
}

// A stand-in for Ollama's OpenAI-compatible chat, on a free port, whose model answers every chat with this text.
async function fakeOllama(answer: string) {
  const server = createServer((request, response) => {
    request.resume()
    request.on('end', () => {
      const event = (delta: object, finish_reason: string | null) =>
        `data: ${JSON.stringify({ model: 'test-model', choices: [{ index: 0, delta, finish_reason }] })}\n\n`
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.end(event({ content: answer }, null) + event({}, 'stop') + 'data: [DONE]\n\n')
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  running.push(server)
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

// One build per mode, made together, that the tests share: the e2e build with the committed .env.e2e, and a production
// build whose .env.production names Ollama, standing in for a real Engine.
let e2e: Build
let production: Build
beforeAll(async () => {
  const ollama = await fakeOllama('Hello from the model.')
  ;[e2e, production] = await Promise.all([
    built('e2e', { '.env.e2e': readFileSync(join(repo, '.env.e2e'), 'utf8') }),
    built('production', { '.env.production': `ASSISTANT_ENGINE=ollama\nOLLAMA_URL=${ollama}\nOLLAMA_MODEL=test-model\n` }),
  ])
}, 60_000)

describe('the e2e build', () => {
  it('takes its settings from the committed .env.e2e, and answers with the scripted assistant', async () => {
    expect(e2e.built).toBe(true)

    const reply = await ask(await started(e2e), 'hello')

    expect(reply.text).toBe('I can search the documents for you. Try "search for policy".')
  })

  it('allows Dev switches by env var', async () => {
    everyDevSwitchOn()

    const reply = await ask(await started(e2e), 'hello')

    expect(reply.status).toBe(500)
  })

  it("allows a request's own Dev switches, for that request only", async () => {
    const server = await started(e2e)

    expect((await ask(server, 'hello', { cookie: 'dev-switch.assistant.fails=on' })).status).toBe(500)
    expect((await ask(server, 'hello')).status).toBe(200)
  })

  it("sets the slow Dev switches' paces to a small part of today's", () => {
    const e2ePaces = devPaces(parseEnv(readFileSync(join(repo, '.env.e2e'), 'utf8')))

    expect(e2ePaces.event).toBeLessThanOrEqual(300 / 5)
    expect(e2ePaces.step).toBeLessThanOrEqual(1500 / 2)
    expect(e2ePaces.search).toBeLessThanOrEqual(2000 / 2)
  })
})

describe('the production build', () => {
  it('takes its settings from .env.production: the Reply comes from the Engine it names', async () => {
    expect(production.built).toBe(true)

    const reply = await ask(await started(production), 'hello')

    expect(reply.text).toBe('Hello from the model.')
  })

  it('has no Dev switches: with every switch asked for, the assistant neither fails nor stops short', async () => {
    everyDevSwitchOn()

    const reply = await ask(await started(production), 'hello', everyDevSwitchCookie)

    expect(reply.status).toBe(200)
    expect(reply.events).toContain('event: message.end')
    expect(serverFilesWith(production, 'ASSISTANT_DROPS')).toEqual([])
    expect(serverFilesWith(production, 'dev-switch.')).toEqual([])
  })

  it('has no scripted assistant: none of the script is in the server it builds', () => {
    expect(serverFilesWith(production, 'I can search the documents for you.')).toEqual([])
    expect(serverFilesWith(production, 'Formatting sample')).toEqual([])
  })

  it('has no scripted assistant: with no Engine in .env.production, the build fails, saying an Engine must be set', async () => {
    const { built: ok, said } = await built('production', { '.env.production': 'OLLAMA_MODEL=test-model\n' })

    expect(ok).toBe(false)
    expect(said).toContain('An Engine must be set')
  })

  it('has no scripted assistant: started with the Engine taken away, it fails, logging that an Engine must be set', async () => {
    vi.stubEnv('ASSISTANT_ENGINE', '')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const reply = await ask(await started(production), 'hello')

    expect(reply.status).toBe(500)
    expect(reply.text).toBe('')
    expect(String(log.mock.calls)).toContain('An Engine must be set')
  })

  it('with no .env.production at all, the build fails the same way', async () => {
    const { built: ok, said } = await built('production', {})

    expect(ok).toBe(false)
    expect(said).toContain('An Engine must be set')
  })
})

describe('the env files in git', () => {
  const git = (...args: string[]) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })

  it('.env.production stays out of git: it is ignored', () => {
    expect(git('check-ignore', '-q', '.env.production').status).toBe(0)
  })

  it('.env.e2e is committed, and holds no secrets', () => {
    expect(git('check-ignore', '-q', '.env.e2e').status).toBe(1)
    const settings = Object.keys(parseEnv(readFileSync(join(repo, '.env.e2e'), 'utf8')))
    expect(settings.filter((name) => /KEY|SECRET|TOKEN|PASSWORD/i.test(name))).toEqual([])
  })
})
