// A dev server the suite runs against: its Manifest (the FEATURES env var), and where its Assistant API is (the
// ASSISTANT_API_URL env var; this app's mock assistant if unset).
export type Server = { url: string; features: string; assistantApiUrl?: string }

// The dev servers the suite runs against; started by playwright.config.ts.
export const servers = {
  all: { url: 'http://localhost:3200', features: 'search,assistant' },
  searchOnly: { url: 'http://localhost:3201', features: 'search' },
  assistantOnly: { url: 'http://localhost:3202', features: 'assistant' },
  otherAssistant: {
    url: 'http://localhost:3203',
    features: 'assistant',
    assistantApiUrl: 'http://localhost:3204/assistant',
  },
} satisfies Record<string, Server>

// The port of the other assistant that otherAssistant points at; e2e/assistant.spec.ts runs it while it needs it.
export const otherAssistantPort = 3204
