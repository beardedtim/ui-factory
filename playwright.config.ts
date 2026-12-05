import { availableParallelism } from 'node:os'
import { defineConfig } from '@playwright/test'
import { build, serve, servers } from './e2e/servers'

// The end-to-end suite (`task e2e`): the specs in e2e/, in a real browser, against the e2e build, on free ports.
export default defineConfig({
  testDir: 'e2e',
  // Up to 4 tests at once, fewer on fewer cores, leaving room for other agents on the machine. They share the servers:
  // each test's Dev switches are its own (e2e/devSwitches.ts), and it checks only the Conversations it made. The list
  // reporter says how many workers a run uses.
  workers: Math.min(4, availableParallelism()),
  fullyParallel: true,
  forbidOnly: true,
  // Each run ends with where its time went, after the list's failures (e2e/statistics.ts).
  reporter: [['list'], ['./e2e/statistics.ts']],
  use: { baseURL: servers.all.url },
  // Each server starts from this run's e2e build. Playwright starts them in this order, one after the other, and
  // before globalSetup, so the first makes the build before it starts: fresh every run, with the settings in .env.e2e
  // (ADR 0008).
  webServer: Object.values(servers).map((server, index) => {
    const { args, env } = serve(server)
    const start = `pnpm vite ${args.join(' ')}`
    return {
      command: index === 0 ? `pnpm vite build --mode e2e --outDir ${build} && ${start}` : start,
      url: server.url,
      env,
      reuseExistingServer: false,
    }
  }),
})
