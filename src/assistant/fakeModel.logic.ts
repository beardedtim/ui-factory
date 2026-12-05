import type { AskModel, Asked, ModelSaid } from './askModel.logic'
import type { ModelScript } from './askModel.logic.contract'

// How the fake model answers one request: as a script, or as a script it works out from what it was asked, which may
// throw to fail the request before it answers.
export type FakeAnswer = ModelScript | ((asked: Asked) => ModelScript | Promise<ModelScript>)

// A model for tests, keeping the contract of asking a model: it answers the first request with the first answer, the
// second with the second, and so on, the last answering every request after it. It keeps what it was asked, and
// whether each answer was stopped before it ended: its signal aborted, or no one read it to the end.
export function fakeModel(...answers: FakeAnswer[]) {
  const asked: Asked[] = []
  const stopped: boolean[] = []
  const ask: AskModel = async (question) => {
    const index = asked.push(question) - 1
    stopped[index] = false
    question.signal.addEventListener('abort', () => (stopped[index] = true), { once: true })
    const answer = answers[Math.min(asked.length, answers.length) - 1]
    const script = typeof answer === 'function' ? await answer(question) : answer
    if ('refuses' in script) throw new Error(script.refuses)
    return scripted(script, question.signal, () => (stopped[index] = true))
  }
  return { ask, asked, stopped }
}

// What the script says, then its end: done, broken, or waiting until the signal aborts. Left before it ends, it says it
// was stopped.
async function* scripted(
  { says, then = 'ends' }: { says: ModelSaid[]; then?: 'ends' | 'breaks' | 'waits' },
  signal: AbortSignal,
  stop: () => void,
): AsyncGenerator<ModelSaid> {
  let ended = false
  try {
    yield* says
    ended = then === 'breaks'
    if (ended) throw new Error('The fake model stopped before it was done')
    if (then === 'waits') await aborted(signal)
    ended = true
  } finally {
    if (!ended) stop()
  }
}

// Throws the signal's reason once it aborts.
const aborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
