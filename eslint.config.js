import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import storybook from 'eslint-plugin-storybook'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const serverIsGiven =
  "The server is given what it needs by the app's wiring: it reaches the network, files and settings only through an Adapter in infrastructure (ADR 0006)."
const onlyEdgeReachesOutside =
  'Only edge files may use fetch, the environment, a Node built-in, a package or the framework (ADR 0012): give this file what it needs.'
const onlyWiringReadsSettings = "Only the app's wiring reads settings: it hands an Adapter the ones it needs (ADR 0006)."

export default defineConfig([
  globalIgnores(['dist', 'storybook-static', 'src/shell/routeTree.gen.edge.ts', '.claude/worktrees', '.verification']),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  storybook.configs['flat/recommended'],
  {
    // Only the app knows Addresses (layer-ownership ticket 06): no string in a widget or page starts with "/".
    files: ['src/widgets/**/*.{ts,tsx}', 'src/pages/**/*.{ts,tsx}', 'src/{search,assistant,shell}/**/*.{view,page}.tsx'],
    ignores: ['**/*.stories.tsx', 'src/widgets/with*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^\\//], TemplateElement[value.raw=/^\\//]',
          message: 'Widgets and pages know no Address: take it from the app (layer-ownership 06).',
        },
      ],
    },
  },
  {
    // The server reaches nothing outside (layer-ownership ticket 15): no network and no settings, its tests included.
    files: ['src/server/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', ...['fetch', 'process'].map((name) => ({ name, message: serverIsGiven }))],
      'no-restricted-properties': [
        'error',
        ...['fetch', 'process'].map((property) => ({ object: 'globalThis', property, message: serverIsGiven })),
      ],
    },
  },
  {
    // In a feature folder, only edge files reach outside (ADR 0012): no network and no settings, tests included.
    files: ['src/{search,assistant,shell}/**/*.{ts,tsx}'],
    ignores: ['**/*.edge.{ts,tsx}', '**/*.edge.test.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', ...['fetch', 'process'].map((name) => ({ name, message: onlyEdgeReachesOutside }))],
      'no-restricted-properties': [
        'error',
        ...['fetch', 'process'].map((property) => ({ object: 'globalThis', property, message: onlyEdgeReachesOutside })),
      ],
    },
  },
  {
    // Only the app's wiring reads settings (layer-ownership ticket 15): an Adapter is handed them.
    files: ['src/infrastructure/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'process', property: 'env', message: onlyWiringReadsSettings },
        { object: 'globalThis', property: 'process', message: onlyWiringReadsSettings },
      ],
    },
  },
])
