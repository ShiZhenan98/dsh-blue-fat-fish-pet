/**
 * Bridge DSH's user-questions service (`ask_user_question`) into the pet's
 * normalized event stream.
 *
 * The host's user-questions channel is delivered to UI clients as a
 * `question/requested` RPC, not as a `session/event`. This bridge therefore
 * wraps the `userQuestions.ask` service method: while a question is pending
 * the pet shows WAITING_FOR_USER, and when the question settles it returns to
 * whatever it was doing. The wrapper is intentionally narrow and only touches
 * the `ask` method, leaving the rest of the service untouched.
 */

import type { NormalizedEvent } from '../core/types'

/** Minimal structural shape of the user-questions service this bridge needs. */
export interface UserQuestionServiceLike {
  ask(request: unknown): Promise<unknown>
}

export interface UserQuestionBridgeOptions {
  /** Called for each synthesized normalized event. */
  emit(event: NormalizedEvent): void
  /** Optional clock for deterministic tests. */
  now?(): number
}

/** Synthetic task id so a pending question never collides with the session task. */
export function questionTaskId(sessionId: string | undefined): string {
  return `user-question:${sessionId ?? 'default'}`
}

function readAgentId(request: unknown): string | undefined {
  if (typeof request !== 'object' || request === null) return undefined
  const agent = (request as { agent?: { id?: unknown } }).agent
  const id = agent?.id
  return typeof id === 'string' ? id : undefined
}

function makeEvent(
  type: 'user_input.required' | 'user_input.resolved',
  timestamp: number,
  taskId: string,
  sessionId: string | undefined,
): NormalizedEvent {
  const event: NormalizedEvent = { type, timestamp, taskId }
  if (sessionId !== undefined) event.sessionId = sessionId
  return event
}

/**
 * Install the user-question → pet event bridge.
 *
 * Returns a disposer that restores the original `ask` method. If the service
 * is absent or does not expose `ask`, this is a no-op.
 */
export function installUserQuestionBridge(
  service: UserQuestionServiceLike | undefined,
  options: UserQuestionBridgeOptions,
): () => void {
  if (!service || typeof service.ask !== 'function') return () => {}

  const { emit, now = Date.now } = options
  const originalAsk = service.ask
  const pendingByTask = new Map<string, number>()

  service.ask = async (request: unknown) => {
    const sessionId = readAgentId(request)
    const taskId = questionTaskId(sessionId)
    const pending = pendingByTask.get(taskId) ?? 0

    if (pending === 0) {
      emit(makeEvent('user_input.required', now(), taskId, sessionId))
    }
    pendingByTask.set(taskId, pending + 1)

    try {
      return await originalAsk.call(service, request)
    } finally {
      const remaining = (pendingByTask.get(taskId) ?? 1) - 1
      if (remaining <= 0) {
        pendingByTask.delete(taskId)
        emit(makeEvent('user_input.resolved', now(), taskId, sessionId))
      } else {
        pendingByTask.set(taskId, remaining)
      }
    }
  }

  return () => {
    service.ask = originalAsk
  }
}
