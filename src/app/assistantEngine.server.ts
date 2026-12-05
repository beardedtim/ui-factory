import { openAiChat } from '../infrastructure/openAiChat'
import type { AskModel } from '../server/askModel'
import type { Engine } from '../server/assistantApi.server'
import { modelEngine } from '../server/modelReply.server'

type Settings = Record<string, string | undefined>

// The Engine that writes the assistant's Replies, if the ASSISTANT_ENGINE setting names one: `ollama` for a model
// running in Ollama, or `together` for a model on Together AI, which costs money, so the server log says so. Either is
// asked through the OpenAI chat Adapter. Without one, the scripted mock writes the Replies.
export function assistantEngine(env: Settings = process.env): Engine | undefined {
  if (env.ASSISTANT_ENGINE === 'ollama') return modelEngine(ollama(env))
  if (env.ASSISTANT_ENGINE !== 'together') return undefined
  const settings = togetherSettings(env)
  console.warn(`Assistant engine: Together AI, model "${settings.model}". Every Reply costs money.`)
  return modelEngine(together(settings))
}

// Where Ollama is and which model it runs, from the OLLAMA_URL and OLLAMA_MODEL settings. The default model won the
// comparison in .docs/adr/0004-default-model.md (`task compare-models`).
export const ollamaSettings = (env: Settings = process.env) => ({
  url: env.OLLAMA_URL || 'http://localhost:11434',
  model: env.OLLAMA_MODEL || 'ministral-3:14b',
})

// Ollama, asked through its OpenAI-compatible API, under `/v1`.
function ollama(env: Settings): AskModel {
  const { url, model } = ollamaSettings(env)
  return openAiChat({ name: 'Ollama', url: `${url.replace(/\/+$/, '')}/v1`, model })
}

// Where Together's API is, which model it runs, the key that pays for it, and how many tokens one call to the model may
// write, thinking included, from the TOGETHER_URL, TOGETHER_MODEL, TOGETHER_API_KEY and TOGETHER_MAX_TOKENS settings;
// a cap that is not a positive whole number is the default. Only `task dev:together` sets the key (.docs/adr/0005-together-engine.md).
export const togetherSettings = (env: Settings = process.env) => ({
  url: env.TOGETHER_URL || 'https://api.together.xyz/v1',
  model: env.TOGETHER_MODEL || 'zai-org/GLM-5.3-Flash',
  key: env.TOGETHER_API_KEY || undefined,
  maxTokens: /^[1-9]\d*$/.test(env.TOGETHER_MAX_TOKENS ?? '') ? Number(env.TOGETHER_MAX_TOKENS) : 16384,
})

// Together, with its key; without one, every Question fails, saying so, and Together is never called.
const together = (settings: ReturnType<typeof togetherSettings>): AskModel =>
  settings.key
    ? openAiChat({ name: 'Together', ...settings })
    : async () => {
        throw new Error('TOGETHER_API_KEY is not set')
      }
