import { describe, expect, it } from 'vitest'
import type { AssistantApi, AssistantEvent } from './assistant.logic'

// The Assistant API contract (see .docs/adr/0001-assistant-api.md), for every implementation of AssistantApi and every
// fake of it to run in its own tests: `assistantApiContract('the fake', () => fakeAssistantApi().api)`. Each test asks
// `newApi` for the implementation, which opens Search in the Workspace for a Question "search for <query>", and opens
// nothing for any other Question.
export function assistantApiContract(implementation: string, newApi: () => AssistantApi) {
  // The Events of a Question that starts a new Conversation, and the id the API gave the Conversation.
  async function startConversation(api: AssistantApi, question: string) {
    const events = await all(api.ask(question, undefined))
    const id = events[0]?.type === 'conversation.start' ? events[0].id : ''
    return { events, id }
  }

  describe(`${implementation} keeps the Assistant API contract`, () => {
    it('announces a new Conversation first, titled by its Question, then sends a Reply from start to end', async () => {
      const { events } = await startConversation(newApi(), 'hello')

      expect(events[0]).toEqual({ type: 'conversation.start', id: expect.any(String), title: 'hello' })
      expect(events[1]).toEqual({ type: 'message.start', id: expect.any(String) })
      expect(events.at(-1)).toEqual({ type: 'message.end' })
    })

    it('starts no new Conversation for a Question in one it made', async () => {
      const api = newApi()
      const { id } = await startConversation(api, 'hello')

      const events = await all(api.ask('hi again', undefined, id))

      expect(events[0]).toEqual({ type: 'message.start', id: expect.any(String) })
      expect(events.at(-1)).toEqual({ type: 'message.end' })
    })

    it('lists the new Conversation first, and keeps its Questions, with nothing in its Workspace', async () => {
      const api = newApi()
      const { id } = await startConversation(api, 'hello')
      await all(api.ask('hi again', undefined, id))

      expect((await api.listConversations())[0]).toEqual({ id, title: 'hello' })
      const conversation = await api.getConversation(id)
      expect(conversation).toMatchObject({ id, title: 'hello', workspace: undefined })
      expect(conversation?.turns.map(({ question }) => question)).toEqual(['hello', 'hi again'])
    })

    it('gives back nothing for a Conversation it does not know', async () => {
      expect(await newApi().getConversation('nope')).toBeUndefined()
    })

    it('fails a Question in a Conversation it does not know', async () => {
      await expect(all(newApi().ask('hello', undefined, 'nope'))).rejects.toThrow()
    })

    it('keeps no Turn for a Reply that was stopped before it was complete', async () => {
      const api = newApi()
      const { id } = await startConversation(api, 'hello')

      for await (const event of api.ask('hi again', undefined, id)) if (event.type === 'message.start') break

      expect((await api.getConversation(id))?.turns.map(({ question }) => question)).toEqual(['hello'])
    })

    it('renames a Conversation, and lists it with its new title', async () => {
      const api = newApi()
      const { id } = await startConversation(api, 'hello')

      expect(await api.renameConversation(id, '  Greetings ')).toEqual({ id, title: 'Greetings' })
      expect((await api.listConversations())[0]).toEqual({ id, title: 'Greetings' })
    })

    it('deletes a Conversation, and then neither lists nor knows it', async () => {
      const api = newApi()
      const { id } = await startConversation(api, 'hello')

      await api.deleteConversation(id)

      expect(await api.getConversation(id)).toBeUndefined()
      expect((await api.listConversations()).map((conversation) => conversation.id)).not.toContain(id)
    })

    it("applies the user's edit of the Workspace the assistant opened, answering with its whole state, newer", async () => {
      const api = newApi()
      const { events, id } = await startConversation(api, 'search for policy')
      const opened = events.find((event) => event.type === 'workspace.update')
      expect(opened).toMatchObject({ id: expect.any(String), widget: 'search', query: 'policy' })

      const edited = await api.editWorkspace(opened?.id ?? '', { widget: 'search', query: 'report' })

      expect(edited).toEqual({ id: opened?.id, version: expect.any(Number), widget: 'search', query: 'report', results: expect.any(Array) })
      expect(edited.version).toBeGreaterThan(opened?.version ?? Infinity)
      expect((await api.getConversation(id))?.workspace).toEqual(edited)
    })

    it('fails an edit of a Workspace it does not know', async () => {
      await expect(newApi().editWorkspace('nope', { widget: 'search', query: 'report' })).rejects.toThrow()
    })
  })
}

async function all(events: AsyncIterable<AssistantEvent>) {
  const received: AssistantEvent[] = []
  for await (const event of events) received.push(event)
  return received
}
