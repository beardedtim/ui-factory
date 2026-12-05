// Where the Assistant API is: the ASSISTANT_API_URL setting, or by default this app's own, at /api/assistant.
export const assistantApiUrl = (env: Record<string, string | undefined> = process.env): string =>
  env.ASSISTANT_API_URL || '/api/assistant'
