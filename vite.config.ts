import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type PluginOption } from 'vite'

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

// A build takes its settings from its mode's env file, and only that one: `.env.e2e` for `vite build --mode e2e`,
// `.env.production` for `vite build` (`--mode production`). They are built into the server, never the browser's code,
// as `import.meta.env.BUILD_SETTINGS`. A production build has no scripted assistant, so its env file must name an
// Engine (.docs/adr/0007-env-file-per-build-mode.md).
const buildSettings = (): Plugin => {
  let root = ''
  return {
    name: 'build-settings',
    apply: 'build',
    config: (config) => void (root = resolve(config.root ?? '')),
    configEnvironment(name, _config, { mode }) {
      if (name === 'client') return
      const file = join(root, `.env.${mode}`)
      const settings = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}
      if (mode === 'production' && !settings.ASSISTANT_ENGINE)
        throw new Error(
          `An Engine must be set: a production build has no scripted assistant, so .env.${mode} must set ASSISTANT_ENGINE (ollama or together)`,
        )
      return { define: { 'import.meta.env.BUILD_SETTINGS': JSON.stringify(settings) } }
    },
  }
}

export default defineConfig({
  server: { port: 3000 },
  // No .env files, neither Vite's nor TanStack Start's: the dev server's settings come from the shell, and a key left
  // in .env.local must not reach the server. Only `task dev:together` loads the Together key, from .env.together
  // (.docs/adr/0005-together-engine.md); only a build reads an env file, its mode's (buildSettings).
  envDir: false,
  plugins: [
    withoutEnvFiles(
      // The Framework's files are the shell's edge files: its router, its routes (as plain data, so every route file
      // carries its role wherever it lives) and the route tree the generator writes from them.
      tanstackStart({
        srcDirectory: 'src/shell',
        router: {
          entry: 'router.edge.tsx',
          routesDirectory: '.',
          virtualRouteConfig: 'src/shell/routes.edge.ts',
          generatedRouteTree: 'routeTree.gen.edge.ts',
        },
      }),
    ),
    viteReact(),
    buildSettings(),
  ],
})
