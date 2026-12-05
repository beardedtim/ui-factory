import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig, type PluginOption } from 'vite'

// These plugins, but for TanStack Start's, which loads every variable of the .env files into the server's
// process.env, whatever envDir says.
const withoutEnvFiles = (plugins: PluginOption[]): PluginOption[] =>
  plugins.flatMap((plugin) =>
    Array.isArray(plugin)
      ? [withoutEnvFiles(plugin)]
      : plugin && 'name' in plugin && plugin.name === 'tanstack-start-core:load-env'
        ? []
        : [plugin],
  )

export default defineConfig({
  server: { port: 3000 },
  // No .env files, neither Vite's nor TanStack Start's: the app's settings come from the shell, and a key left in
  // .env.local must not reach the server. Only `task dev:together` loads the Together key, from .env.together
  // (.docs/adr/0005-together-engine.md).
  envDir: false,
  plugins: [withoutEnvFiles(tanstackStart({ srcDirectory: 'src/app' })), viteReact()],
})
