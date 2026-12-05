import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import type { Server as HttpServer } from 'node:http'
import { join } from 'node:path'
import { freePorts } from './freePorts'

// A server of the e2e build the suite runs against: its Manifest (the FEATURES env var), and where its Assistant API
// is (the ASSISTANT_API_URL env var; this app's own if unset). Both are given when it starts, and win over the build's.
export type Server = { url: string; features: string; assistantApiUrl?: string }

const repo = join(import.meta.dirname, '..')
const builds = join(repo, 'node_modules', '.e2e-builds')

// This run's own ports and build folder, chosen once: Playwright loads this file in its main process, which chooses
// them, and again in each worker, which inherits them. The build is under node_modules, so its server finds its
// packages, and is removed when the main process exits, however the run ends.
if (!process.env.E2E_BUILD) {
  process.env.E2E_PORTS = (await freePorts(3)).join(',')
  mkdirSync(builds, { recursive: true })
  const folder = mkdtempSync(join(builds, 'run-'))
  process.env.E2E_BUILD = folder
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }))
}
const [all, searchOnly, assistantOnly] = process.env.E2E_PORTS!.split(',')

// Where this run's e2e build goes; playwright.config.ts makes it before starting any server.
export const build = process.env.E2E_BUILD

// The servers every spec may use, each on a free port of this run's; started by playwright.config.ts.
export const servers = {
  all: { url: `http://localhost:${all}`, features: 'search,assistant' },
  searchOnly: { url: `http://localhost:${searchOnly}`, features: 'search' },
  assistantOnly: { url: `http://localhost:${assistantOnly}`, features: 'assistant' },
} satisfies Record<string, Server>

// The command that starts a server from this run's build on this port, and the env it starts with. --bypass-lock: Vite
// otherwise refuses a second server for the same project. Each test's Dev switches come with its own requests
// (e2e/devSwitches.ts).
export const serve = ({ url, features, assistantApiUrl = '' }: Server) => ({
  args: ['preview', '--outDir', build, '--port', new URL(url).port, '--strictPort', '--bypass-lock'],
  env: { FEATURES: features, ASSISTANT_API_URL: assistantApiUrl },
})

// A server from this run's build with the assistant only, whose Assistant API is `api`, another assistant a spec runs;
// each on a free port of its own, so every spec that starts one has its own. `stop` stops both.
export async function startOtherAssistant(api: HttpServer) {
  const [port, apiPort] = await freePorts(2)
  const server = { url: `http://localhost:${port}`, features: 'assistant' }
  const assistantApiUrl = `http://localhost:${apiPort}/assistant`
  await new Promise<void>((resolve) => api.listen(apiPort, resolve))
  const { args, env } = serve({ ...server, assistantApiUrl })
  const app = spawn(process.execPath, [join(repo, 'node_modules', 'vite', 'bin', 'vite.js'), ...args], {
    cwd: repo,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  await until(async () => (await fetch(server.url).catch(() => undefined))?.ok)
  return {
    url: server.url,
    assistantApiUrl,
    stop: () => {
      app.kill()
      return new Promise<void>((resolve) => api.close(() => resolve()))
    },
  }
}

// The other assistant a spec started, and the server from this run's build that points at it.
export type OtherAssistant = Awaited<ReturnType<typeof startOtherAssistant>>

async function until(ready: () => Promise<boolean | undefined>) {
  while (!(await ready())) await new Promise((resolve) => setTimeout(resolve, 100))
}
