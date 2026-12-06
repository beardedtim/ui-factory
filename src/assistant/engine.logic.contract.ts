import { describe, expect, it } from 'vitest'
import type { AssistantEvent } from './assistant.logic'
import type { FoundDocument } from '../search/search.logic'
import type { Engine, EngineEvent, ReplyTool } from './engine.logic'

// What a test asks an Engine to do with one Question: answer it without a tool, look the Query up, or show Search for
// the Query in the Workspace. The Reply has the tools the Search Widget declares, `search_documents`, which looks up,
// and `show_search`, which shows.
export type EngineTask = { does: 'answers' } | { does: 'looks up' | 'shows a search'; query: string }

// The contract of an Engine (engine.logic.ts), for every Engine to run in its own tests:
// `engineContract('the scripted Engine', (task) => ({ engine: scriptEngine(...), question: '...' }))`.
// `engineThat` gives the Engine, and the Question that has it do the task.
export function engineContract(implementation: string, engineThat: (task: EngineTask) => { engine: Engine; question: string }) {
  const policy: FoundDocument = { id: 'p', title: 'Leave Policy', type: 'Policy', snippet: 'Annual leave is 25 days.' }

  // Tools that find the one policy, and note each use: the Events they send are the only ones an Engine can get them
  // from.
  function notedTools() {
    const used: string[] = []
    const tool = { description: 'A tool that notes each use.', parameters: { type: 'object' }, widget: 'search' }
    const tools: ReplyTool[] = [
      {
        ...tool,
        name: 'search_documents',
        async *use({ query }) {
          used.push(`search_documents(${query})`)
          yield { type: 'step.start', id: 'looked', title: `Looking for ${query}` }
          yield { type: 'step.end', id: 'looked', title: `Looked for ${query}` }
          return { told: 'Found the Leave Policy.', counted: true, state: { widget: 'search', query, results: [policy] } }
        },
      },
      {
        ...tool,
        name: 'show_search',
        async *use({ query }) {
          used.push(`show_search(${query})`)
          const state = { widget: 'search', query, results: [policy] }
          yield { type: 'workspace.update', id: 'shown', version: 1, ...state }
          return { told: 'Shown.', counted: false, state }
        },
      },
    ]
    return { tools, used }
  }

  // The Reply's Events to the Question that has the Engine do the task, and the tools it used.
  async function replyTo(task: EngineTask) {
    const { engine, question } = engineThat(task)
    const { tools, used } = notedTools()
    const events: EngineEvent[] = []
    const reply = await engine({ question, turns: [], workspace: {}, briefing: [], tools, signal: new AbortController().signal })
    for await (const event of reply) events.push(event)
    return { events, used }
  }

  const types = (events: EngineEvent[]) => events.map(({ type }) => type)
  const text = (events: EngineEvent[]) => events.map((event) => (event.type === 'text.delta' ? event.text : '')).join('')
  // The Events of the Reply, in order, without the Engine's own messages.
  const reply = (events: EngineEvent[]) => events.filter((event): event is AssistantEvent => event.type !== 'model.messages')

  describe(`${implementation} keeps the contract of an Engine`, () => {
    it('gives a Reply from message.start to message.end, with text, and uses no tool it was not asked to', async () => {
      const { events, used } = await replyTo({ does: 'answers' })

      expect(types(reply(events)).at(0)).toBe('message.start')
      expect(types(events).at(-1)).toBe('message.end')
      expect(text(events)).not.toBe('')
      expect(used).toEqual([])
    })

    it('looks the Query up with the tool that looks up, passing on its Step, within the Reply', async () => {
      const { events, used } = await replyTo({ does: 'looks up', query: 'leave' })

      expect(used).toEqual(['search_documents(leave)'])
      expect(reply(events)).toEqual(
        expect.arrayContaining([
          { type: 'step.start', id: 'looked', title: 'Looking for leave' },
          { type: 'step.end', id: 'looked', title: 'Looked for leave' },
        ]),
      )
      expect(types(reply(events)).at(0)).toBe('message.start')
      expect(types(events).at(-1)).toBe('message.end')
    })

    it('shows a search with the tool that shows, passing on its Workspace Event, within the Reply', async () => {
      const { events, used } = await replyTo({ does: 'shows a search', query: 'leave' })

      expect(used).toEqual(['show_search(leave)'])
      expect(reply(events)).toContainEqual({
        type: 'workspace.update',
        id: 'shown',
        version: 1,
        widget: 'search',
        query: 'leave',
        results: [policy],
      })
      expect(types(reply(events)).at(0)).toBe('message.start')
      expect(types(events).at(-1)).toBe('message.end')
    })
  })
}
