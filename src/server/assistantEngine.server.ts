import type { Engine } from './assistantApi.server'
import { ollamaEngine, ollamaSettings } from './ollama.server'
import { togetherEngine, togetherSettings } from './together.server'

// The Engine that writes the assistant's Replies, if the ASSISTANT_ENGINE setting names one: `ollama` for a model
// running in Ollama, or `together` for a model on Together AI, which costs money, so the server log says so. Without
// it, the scripted mock writes them.
export function assistantEngine(env: Record<string, string | undefined> = process.env): Engine | undefined {
  if (env.ASSISTANT_ENGINE === 'ollama') return ollamaEngine(ollamaSettings(env))
  if (env.ASSISTANT_ENGINE !== 'together') return undefined
  const settings = togetherSettings(env)
  console.warn(`Assistant engine: Together AI, model "${settings.model}". Every Reply costs money.`)
  return togetherEngine(settings)
}
