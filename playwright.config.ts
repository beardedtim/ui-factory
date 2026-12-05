import { defineConfig } from '@playwright/test'
import { servers, type Server } from './e2e/servers'

// The end-to-end suite (`task e2e`): the specs in e2e/, in a real browser, against `vite dev`.
export default defineConfig({
  testDir: 'e2e',
  // One at a time: the `.search-*` and `.assistant-*` flag files make every search or Question on a server fail or
  // slow.
  workers: 1,
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: servers.all.url },
  // --bypass-lock: Vite otherwise refuses a second dev server for the same project.
  webServer: Object.values<Server>(servers).map(({ url, features, assistantApiUrl = '' }) => ({
    command: `pnpm vite dev --port ${new URL(url).port} --strictPort --bypass-lock`,
    url,
    env: { FEATURES: features, ASSISTANT_API_URL: assistantApiUrl },
    reuseExistingServer: false,
  })),
})
