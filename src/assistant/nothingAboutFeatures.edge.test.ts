import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// The Assistant learns of a Widget only from the declaration it is handed (src/search/searchWidget.logic.ts,
// src/documents/documentWidget.logic.ts), so its folder says nothing about Search or Documents: not their names, not
// Search's Query, not their tools. Its tests, stories and Contract tests may, as they try the Assistant with them; so
// may the system prompt, in its general wording about the app.
const folder = 'src/assistant'
const triesTheAssistant = /\.(test|stories|contract)\.tsx?$/
const generalWording = 'assistantSystemPrompt.logic.md'

// Search's and Documents' names, wherever they stand (so their tools too, `show_search`, `search_documents`,
// `open_document`, `read_document`), and Search's Query as a word of its own, which TanStack Query's names (`useQuery`,
// `@tanstack/react-query`) are not.
const aboutAFeature = /search|document|(?<![\w-])query(?![\w-])/i

it("says nothing about Search or Documents, Search's Query or their tools in the Assistant's folder, outside its tests and stories", () => {
  const lines = readdirSync(folder)
    .filter((file) => !triesTheAssistant.test(file) && file !== generalWording)
    .flatMap((file) =>
      readFileSync(`${folder}/${file}`, 'utf8')
        .split('\n')
        .flatMap((line, index) => (aboutAFeature.test(`${file} ${line}`) ? [`${file}:${index + 1}: ${line.trim()}`] : [])),
    )

  expect(lines).toEqual([])
})
