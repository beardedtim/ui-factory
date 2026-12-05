import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import storybook from 'eslint-plugin-storybook'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist', 'storybook-static', 'src/app/routeTree.gen.ts', '.claude/worktrees', '.verification']),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  storybook.configs['flat/recommended'],
  {
    // Only the app knows Addresses (layer-ownership ticket 06): no string in a widget or page starts with "/".
    files: ['src/widgets/**/*.{ts,tsx}', 'src/pages/**/*.{ts,tsx}'],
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
])
