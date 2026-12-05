import { defineConfig } from '@playwright/test'
import { devSwitchesFile } from './e2e/devSwitches'
import { servers, type Server } from './e2e/servers'

// The end-to-end suite (`task e2e`): the specs in e2e/, in a real browser, against `vite dev`.
export default defineConfig({
  testDir: 'e2e',
  // One at a time: a spec's Dev switches make every search or Question on every server fail or slow.
  workers: 1,
  forbidOnly: true,
  reporter: 'list',
  // Every Dev switch off before the first spec (see e2e/devSwitches.ts).
  globalSetup: './e2e/globalSetup.ts',
  use: { baseURL: servers.all.url },
  // --bypass-lock: Vite otherwise refuses a second dev server for the same project. Every server reads the suite's own
  // switches file, never config/dev.yaml.
  webServer: Object.values<Server>(servers).map(({ url, features, assistantApiUrl = '' }) => ({
    command: `pnpm vite dev --port ${new URL(url).port} --strictPort --bypass-lock`,
    url,
    env: { FEATURES: features, ASSISTANT_API_URL: assistantApiUrl, DEV_SWITCHES_FILE: devSwitchesFile },
    reuseExistingServer: false,
  })),
})
