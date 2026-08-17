import { describe, expect, it } from 'vitest'
import type { NormalizedEvent } from '../src/core/types'
import {
  installUserQuestionBridge,
  questionTaskId,
  type UserQuestionServiceLike,
} from '../src/integration/userQuestionBridge'

function makeService() {
  const resolvers: Array<(value: unknown) => void> = []
  const calls: unknown[] = []
  const service: UserQuestionServiceLike = {
    ask(request: unknown) {
      calls.push(request)
      return new Promise((resolve) => {
        resolvers.push(resolve)
      })
    },
  }
  return { service, resolvers, calls }
}

describe('userQuestionBridge', () => {
  it('emits user_input.required while a question is pending and resolved when it settles', async () => {
    const { service, resolvers } = makeService()
    const events: NormalizedEvent[] = []
    const dispose = installUserQuestionBridge(service, { emit: e => events.push(e), now: () => 123 })

    const promise = service.ask({ agent: { id: 's1' } })
    expect(events).toEqual([
      { type: 'user_input.required', timestamp: 123, sessionId: 's1', taskId: questionTaskId('s1') },
    ])

    resolvers[0]?.('ok')
    await promise
    expect(events).toHaveLength(2)
    expect(events[1]).toEqual({
      type: 'user_input.resolved',
      timestamp: 123,
      sessionId: 's1',
      taskId: questionTaskId('s1'),
    })

    dispose()
  })

  it('tracks concurrent questions per task and only resolves when all settle', async () => {
    const { service, resolvers } = makeService()
    const events: NormalizedEvent[] = []
    installUserQuestionBridge(service, { emit: e => events.push(e), now: () => 1 })

    const first = service.ask({ agent: { id: 's1' } })
    const second = service.ask({ agent: { id: 's1' } })
    // Two pending questions on the same session still emit one required.
    expect(events.filter(e => e.type === 'user_input.required')).toHaveLength(1)

    // Resolving only the first keeps waiting active.
    resolvers[0]?.('first')
    await first
    expect(events.some(e => e.type === 'user_input.resolved')).toBe(false)

    // Resolving the second emits the final resolved event.
    resolvers[1]?.('second')
    await second
    expect(events.filter(e => e.type === 'user_input.resolved')).toHaveLength(1)
  })

  it('tracks separate sessions independently', async () => {
    const { service, resolvers } = makeService()
    const events: NormalizedEvent[] = []
    installUserQuestionBridge(service, { emit: e => events.push(e), now: () => 1 })

    const a = service.ask({ agent: { id: 's1' } })
    const b = service.ask({ agent: { id: 's2' } })
    expect(events.filter(e => e.type === 'user_input.required')).toHaveLength(2)

    resolvers[0]?.('a')
    await a
    // s1 resolved, s2 still waiting -> global resolved only for s1.
    expect(events.filter(e => e.type === 'user_input.resolved' && e.sessionId === 's1')).toHaveLength(1)
    expect(events.filter(e => e.type === 'user_input.resolved' && e.sessionId === 's2')).toHaveLength(0)

    resolvers[1]?.('b')
    await b
    expect(events.filter(e => e.type === 'user_input.resolved' && e.sessionId === 's2')).toHaveLength(1)
  })

  it('does nothing when the service is absent', () => {
    const events: NormalizedEvent[] = []
    const dispose = installUserQuestionBridge(undefined, { emit: e => events.push(e) })
    expect(events).toHaveLength(0)
    dispose()
  })

  it('restores the original ask method on dispose', async () => {
    const { service, resolvers } = makeService()
    const original = service.ask
    const dispose = installUserQuestionBridge(service, { emit: () => {} })

    const promise = service.ask({})
    dispose()
    expect(service.ask).toBe(original)

    resolvers[0]?.('ok')
    await promise
  })
})
