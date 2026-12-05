// The dev servers the suite runs against, one per Manifest (the FEATURES env var); started by playwright.config.ts.
export const servers = {
  all: { url: 'http://localhost:3200', features: 'search,assistant' },
  searchOnly: { url: 'http://localhost:3201', features: 'search' },
  assistantOnly: { url: 'http://localhost:3202', features: 'assistant' },
}
