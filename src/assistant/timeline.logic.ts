import type { AssistantEvent, KeptPart, ReplyPart, Step } from './assistant.logic'

// A Reply's Timeline, as ADR 0002 makes it from its Events, written once for the Assistant API, which keeps it, and
// the UI, which shows it.

// The Timeline once this Event arrives: text or Thinking adds to the last part while it is of the same kind, or else
// starts a new part below it; a Step is placed where it starts, running, and worded as it ends, done or failed; a Step
// that ends without starting is added where it ends. Any other Event changes nothing.
export function timeline(parts: ReplyPart[], event: AssistantEvent): ReplyPart[] {
  switch (event.type) {
    case 'text.delta':
    case 'thinking.delta': {
      const type = event.type === 'text.delta' ? 'text' : 'thinking'
      const last = parts.at(-1)
      return last?.type === type
        ? [...parts.slice(0, -1), { type, text: last.text + event.text }]
        : [...parts, { type, text: event.text }]
    }
    case 'step.start':
      return [...parts, { type: 'step', id: event.id, title: event.title, status: 'running' }]
    case 'step.end': {
      const { id, title, detail, failed } = event
      const step: Step = { type: 'step', id, title, ...(detail && { detail }), status: failed ? 'failed' : 'done' }
      return parts.some((part) => part.type === 'step' && part.id === id)
        ? parts.map((part) => (part.type === 'step' && part.id === id ? step : part))
        : [...parts, step]
    }
    default:
      return parts
  }
}

// The Timeline as the Assistant API keeps it: each Step without its id or status, failed if it failed, and one still
// running as it began.
export const kept = (parts: ReplyPart[]): KeptPart[] =>
  parts.map((part) =>
    part.type === 'step'
      ? { type: 'step', title: part.title, ...(part.detail && { detail: part.detail }), ...(part.status === 'failed' && { failed: true }) }
      : part,
  )

// A kept Timeline as the UI shows it: each Step done or failed, as it ended, with its place in the Timeline as its id.
export const fromKept = (parts: KeptPart[]): ReplyPart[] =>
  parts.map((part, index) =>
    part.type === 'step'
      ? {
          type: 'step',
          id: String(index),
          title: part.title,
          ...(part.detail && { detail: part.detail }),
          status: part.failed ? 'failed' : 'done',
        }
      : part,
  )
