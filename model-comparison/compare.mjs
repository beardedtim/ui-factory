// Compares models in Ollama on this machine as the assistant's model: each answers the kept Questions
// (questions.json) through the app's own Assistant API and the model Engine, asking Ollama, round after round, one
// model at a time, and the results print as markdown tables, as in .docs/adr/0004-default-model.md. Needs Ollama
// running at OLLAMA_URL (default http://localhost:11434) with the models pulled. Run from the repo root:
//   task compare-models                           every candidate below, 3 rounds
//   task compare-models -- gemma4:12b qwen3:14b   only these models
//   ROUNDS=1 task compare-models                  fewer rounds
// Each model is loaded before it is timed, so loading does not count, and unloaded after, as `ollama stop` does.
import { readFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const candidates = [
  'gemma4:12b',
  'qwen3:14b',
  'qwen3.5:9b',
  'gpt-oss:20b',
  'ministral-3:14b',
  'llama3.1:8b',
  'granite3.3:8b',
  'mistral-nemo:12b',
]
const url = process.env.OLLAMA_URL || 'http://localhost:11434'
const rounds = Number(process.env.ROUNDS || 3)
const models = process.argv.slice(2).filter((arg) => arg !== '--')
const conversations = JSON.parse(readFileSync(new URL('./questions.json', import.meta.url), 'utf8'))
const { module: comparison } = await runnerImport(new URL('./comparison.ts', import.meta.url).pathname, {
  configFile: false,
  logLevel: 'error',
})

// Asks Ollama to keep the model loaded for this long, loading it now, or, with 0, to unload it.
async function keepLoaded(model, keepAlive) {
  const response = await fetch(new URL('/api/generate', url), {
    method: 'POST',
    body: JSON.stringify({ model, keep_alive: keepAlive }),
  })
  if (!response.ok) throw new Error(`Ollama refused model "${model}": ${await response.text()}`)
  await response.text()
}

// Where the loaded model runs, as `ollama ps` says it, e.g. "100% GPU", and with how much context.
async function processor(model) {
  const { models: loaded } = await (await fetch(new URL('/api/ps', url))).json()
  const { size, size_vram: vram, context_length: context } = loaded.find(({ name }) => name === model) ?? {}
  if (!size) return 'not loaded'
  const gpu = Math.round((vram / size) * 100)
  return `${gpu === 100 ? '100% GPU' : gpu === 0 ? '100% CPU' : `${100 - gpu}%/${gpu}% CPU/GPU`}, context ${context}`
}

const seconds = (milliseconds) => (milliseconds === undefined ? '-' : `${(milliseconds / 1000).toFixed(1)} s`)
const logged = (answer, round) =>
  console.log(
    `  ${round}. ${answer.question} → ${answer.tools.join(', ') || 'no tool'}` +
      ` · tool ${answer.rightTool ? 'right' : 'WRONG'} · answer ${answer.right ? 'right' : 'WRONG'}` +
      ` · first words ${seconds(answer.firstWords)}` +
      ` · ${answer.streaming === undefined ? '-' : Math.round(answer.streaming)} chars/s · whole ${seconds(answer.whole)}` +
      (answer.failed ? ` · FAILED: ${answer.failed}` : '') +
      (answer.right ? '' : `\n     said: ${JSON.stringify(answer.said.slice(0, 300))}`),
  )

const results = []
for (const model of models.length > 0 ? models : candidates) {
  try {
    await keepLoaded(model, '30m')
    console.log(`\n== ${model}: ${await processor(model)}`)
    results.push(await comparison.comparedModel({ url, model, conversations, rounds, onAnswer: logged }))
  } catch (error) {
    console.log(`\n== ${model}: skipped: ${error.message}`)
  } finally {
    await keepLoaded(model, 0).catch(() => {})
  }
}
const asked = conversations.flat().filter(({ scripted }) => !scripted).length
console.log(`\n${rounds} round(s) of ${asked} Questions, ${new Date().toISOString().slice(0, 10)}:\n`)
console.log(comparison.resultsTable(results))
