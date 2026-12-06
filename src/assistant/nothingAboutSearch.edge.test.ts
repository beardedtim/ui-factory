import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// The Assistant learns of a Widget only from the declaration it is handed (src/search/searchWidget.logic.ts), so its
// folder says nothing about Search: not its name, not its Query, not its tools. Its tests, stories and Contract tests
// may, as they try the Assistant with Search; so may the system prompt, in its general wording about the app.
const folder = 'src/assistant'
const triesTheAssistant = /\.(test|stories|contract)\.tsx?$/
const generalWording = 'assistantSystemPrompt.logic.md'

// Search's name, wherever it stands (so its tools too, `show_search` and `search_documents`), and its Query as a word
// of its own, which TanStack Query's names (`useQuery`, `@tanstack/react-query`) are not.
const aboutSearch = /search|(?<![\w-])query(?![\w-])/i

it("says nothing about Search, its Query or its tools in the Assistant's folder, outside its tests and stories", () => {
  const lines = readdirSync(folder)
    .filter((file) => !triesTheAssistant.test(file) && file !== generalWording)
    .flatMap((file) =>
      readFileSync(`${folder}/${file}`, 'utf8')
        .split('\n')
        .flatMap((line, index) => (aboutSearch.test(`${file} ${line}`) ? [`${file}:${index + 1}: ${line.trim()}`] : [])),
    )

  expect(lines).toEqual([])
})
