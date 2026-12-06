import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import storybook from 'eslint-plugin-storybook'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const onlyEdgeReachesOutside =
  'Only edge files may use fetch, the environment, a Node built-in, a package or the framework (ADR 0013): give this file what it needs.'

export default defineConfig([
  globalIgnores(['dist', 'storybook-static', 'src/shell/routeTree.gen.edge.ts', '.claude/worktrees', '.verification']),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  storybook.configs['flat/recommended'],
  {
    // Only the shell's edge files know Addresses (ADR 0013): no string in a view or page starts with "/".
    files: ['src/**/*.{view,page}.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^\\//], TemplateElement[value.raw=/^\\//]',
          message: 'Views and pages know no Address: take it as a prop, or from a Session (ADR 0013).',
        },
      ],
    },
  },
  {
    // Only edge files reach outside (ADR 0013): no network and no settings anywhere else, tests included.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.edge.{ts,tsx}', '**/*.edge.test.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', ...['fetch', 'process'].map((name) => ({ name, message: onlyEdgeReachesOutside }))],
      'no-restricted-properties': [
        'error',
        ...['fetch', 'process'].map((property) => ({ object: 'globalThis', property, message: onlyEdgeReachesOutside })),
      ],
    },
  },
])
