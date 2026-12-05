import { defineConfig } from '@playwright/test'
import { servers } from './e2e/servers'

// The end-to-end suite (`task e2e`): the specs in e2e/, in a real browser, against `vite dev`.
export default defineConfig({
  testDir: 'e2e',
  // One at a time: the `.search-fails` and `.search-slow` flag files make every search on a server fail or slow.
  workers: 1,
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: servers.all.url },
  // --bypass-lock: Vite otherwise refuses a second dev server for the same project.
  webServer: Object.values(servers).map(({ url, features }) => ({
    command: `pnpm vite dev --port ${new URL(url).port} --strictPort --bypass-lock`,
    url,
    env: { FEATURES: features },
    reuseExistingServer: false,
  })),
})
