import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// A dev server the suite runs against: its Manifest (the FEATURES env var), and where its Assistant API is (the
// ASSISTANT_API_URL env var; this app's own if unset).
export type Server = { url: string; features: string; assistantApiUrl?: string }

// The first of this worktree's five ports: the number in e2e/.ports, or 3200. Whoever runs the suite writes the file
// (it is gitignored), choosing a base that is free, so worktrees with different bases can run the suite side by side.
export function basePort(file = join(import.meta.dirname, '.ports')) {
  if (!existsSync(file)) return 3200
  const port = Number(readFileSync(file, 'utf8'))
  if (!Number.isInteger(port) || port <= 0) throw new Error(`${file} should hold one port number, such as 3300`)
  return port
}

// The dev servers the suite runs against, on the base port and the next three; the other assistant that
// otherAssistant points at is on the fifth.
export const serversAt = (base: number) =>
  ({
    all: { url: `http://localhost:${base}`, features: 'search,assistant' },
    searchOnly: { url: `http://localhost:${base + 1}`, features: 'search' },
    assistantOnly: { url: `http://localhost:${base + 2}`, features: 'assistant' },
    otherAssistant: {
      url: `http://localhost:${base + 3}`,
      features: 'assistant',
      assistantApiUrl: `http://localhost:${base + 4}/assistant`,
    },
  }) satisfies Record<string, Server>

// This run's servers; started by playwright.config.ts.
export const servers = serversAt(basePort())

// The port of the other assistant that otherAssistant points at; e2e/assistant.spec.ts runs it while it needs it.
export const otherAssistantPort = Number(new URL(servers.otherAssistant.assistantApiUrl).port)
