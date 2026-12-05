import { describe, expect, it } from 'vitest'
import type { AskModel, ModelSaid } from './askModel.logic'

// What a model does when it is asked, as a test scripts it: says these pieces, then ends, breaks before it is done, or
// waits, still answering, until it is stopped; or refuses before it answers, saying why.
export type ModelScript = { says: ModelSaid[]; then?: 'ends' | 'breaks' | 'waits' } | { refuses: string }

// The contract of asking a model (askModel.logic.ts), for every Adapter that asks one, and the fake model, to run in its own
// tests: `askModelContract('the fake model', async (script) => fakeModel(script).ask)`. `modelThat` gives the
// implementation, asking a stand-in for its outside system that answers every request as the script says.
export function askModelContract(implementation: string, modelThat: (script: ModelScript) => Promise<AskModel>) {
  const question = { messages: [{ role: 'user' as const, content: 'hello' }] }

  // Everything the answer says, until it ends.
  async function all(answer: AsyncIterable<ModelSaid>) {
    const said: ModelSaid[] = []
    for await (const piece of answer) said.push(piece)
    return said
  }

  describe(`${implementation} keeps the contract of asking a model`, () => {
    it('streams what the model says, in order: its thinking and text a piece at a time, then ends', async () => {
      const says: ModelSaid[] = [
        { type: 'thinking', text: 'A greeting.' },
        { type: 'text', text: 'Hello ' },
        { type: 'text', text: 'there.' },
      ]
      const ask = await modelThat({ says })

      const answer = await ask({ ...question, signal: new AbortController().signal })

      expect(await all(answer)).toEqual(says)
    })

    it('gives each tool the model calls whole, with its id and its arguments', async () => {
      const says: ModelSaid[] = [
        { type: 'text', text: 'Let me look.' },
        { type: 'tool call', id: 'call_1', name: 'search_documents', arguments: { query: 'travel policy' } },
        { type: 'tool call', id: 'call_2', name: 'show_search', arguments: { query: 'report' } },
      ]
      const ask = await modelThat({ says })

      const answer = await ask({
        ...question,
        tools: [{ name: 'search_documents', description: 'Look documents up.', parameters: { type: 'object' } }],
        signal: new AbortController().signal,
      })

      expect(await all(answer)).toEqual(says)
    })

    it('fails before it answers when the model refuses, saying why', async () => {
      const ask = await modelThat({ refuses: "model 'test-model' not found" })

      await expect(ask({ ...question, signal: new AbortController().signal })).rejects.toThrow(
        "model 'test-model' not found",
      )
    })

    it('breaks the answer, after what the model said, when it stops before it is done', async () => {
      const ask = await modelThat({ says: [{ type: 'text', text: 'Pages ' }], then: 'breaks' })
      const said: ModelSaid[] = []

      const answer = await ask({ ...question, signal: new AbortController().signal })
      const reading = (async () => {
        for await (const piece of answer) said.push(piece)
      })()

      await expect(reading).rejects.toThrow()
      expect(said).toEqual([{ type: 'text', text: 'Pages ' }])
    })

    it('stops the answer when the signal aborts', async () => {
      const ask = await modelThat({ says: [{ type: 'text', text: 'Filing is ' }], then: 'waits' })
      const stop = new AbortController()
      const answer = (await ask({ ...question, signal: stop.signal }))[Symbol.asyncIterator]()

      expect((await answer.next()).value).toEqual({ type: 'text', text: 'Filing is ' })
      stop.abort()

      await expect(answer.next()).rejects.toThrow()
    })
  })
}
