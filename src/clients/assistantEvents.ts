import { assistantEventTypes, type AssistantEvent } from '../core/assistant'
import { readEvents } from '../assistant/serverSentEvents.logic'

// The Events in a response body from the Assistant API, as they arrive. Event types it does not know are skipped, so
// the API can add new ones.
export const readAssistantEvents = (body: ReadableStream<Uint8Array>): AsyncIterable<AssistantEvent> =>
  readEvents<AssistantEvent>(body, assistantEventTypes)
