import { describe, expect, it, vi } from 'vitest'
import { PetStateMachine } from '../src/core/PetStateMachine'
import type { NormalizedEvent } from '../src/core/types'
import { createFakeClock } from './helpers/fakeClock'

function evt(type: NormalizedEvent['type'], taskId?: string, timestamp = 0): NormalizedEvent {
  const e: NormalizedEvent = { type, timestamp }
  if (taskId) e.taskId = taskId
  return e
}

describe('PetStateMachine', () => {
  it('starts in IDLE', () => {
    const { clock } = createFakeClock()
    const machine = new PetStateMachine({ clock })
    expect(machine.state).toBe('IDLE')
  })

  it('transitions to WORKING on tool.started', () => {
    const { clock } = createFakeClock()
    const states: string[] = []
    const machine = new PetStateMachine({ clock, onChange: s => states.push(s) })
    machine.onEvent(evt('tool.started', 'a'))
    expect(machine.state).toBe('WORKING')
    expect(states).toContain('WORKING')
  })

  it('resolves multi-task states by priority (WAITING beats WORKING)', () => {
    const { clock } = createFakeClock()
    const machine = new PetStateMachine({ clock })
    machine.onEvent(evt('tool.started', 'a'))
    expect(machine.state).toBe('WORKING')
    machine.onEvent(evt('user_input.required', 'b'))
    expect(machine.state).toBe('WAITING_FOR_USER')
  })

  it('clears WAITING_FOR_USER when user_input.resolved arrives', () => {
    const { clock, advance } = createFakeClock()
    const machine = new PetStateMachine({ clock })
    machine.onEvent(evt('user_input.required', 'a'))
    expect(machine.state).toBe('WAITING_FOR_USER')
    machine.onEvent(evt('user_input.resolved', 'a'))
    // Lower-priority downgrades wait out the minimum hold before committing.
    expect(machine.state).toBe('WAITING_FOR_USER')
    advance(250)
    expect(machine.state).toBe('IDLE')
  })

  it('expires SUCCESS back to IDLE after flashMs', () => {
    const { clock, advance } = createFakeClock()
    const machine = new PetStateMachine({ clock, flashMs: 1000 })
    machine.onEvent(evt('task.completed', 'a'))
    expect(machine.state).toBe('SUCCESS')
    advance(1000)
    expect(machine.state).toBe('IDLE')
  })

  it('keeps a stale idle event from clobbering THINKING', () => {
    const { clock } = createFakeClock()
    const machine = new PetStateMachine({ clock })
    machine.onEvent(evt('agent.thinking', 'a'))
    expect(machine.state).toBe('THINKING')
    machine.onEvent(evt('session.idle', 'a'))
    expect(machine.state).toBe('THINKING')
  })

  it('keeps a stale idle event from clobbering WORKING, then tool activity expires', () => {
    const { clock, advance } = createFakeClock()
    const machine = new PetStateMachine({ clock, toolMs: 5000 })
    machine.onEvent(evt('tool.started', 'a'))
    expect(machine.state).toBe('WORKING')
    machine.onEvent(evt('session.idle', 'a'))
    expect(machine.state).toBe('WORKING')
    advance(5000)
    expect(machine.state).toBe('IDLE')
  })

  it('uses per-state transient durations for SUCCESS', () => {
    const { clock, advance } = createFakeClock()
    const machine = new PetStateMachine({ clock, flashDurations: { SUCCESS: 4000 } })
    machine.onEvent(evt('task.completed', 'a'))
    advance(2500)
    expect(machine.state).toBe('SUCCESS')
    advance(1600)
    expect(machine.state).toBe('IDLE')
  })

  it('updates a transient duration at runtime', () => {
    const { clock, advance } = createFakeClock()
    const machine = new PetStateMachine({ clock, flashMs: 1000 })
    machine.setTransientDuration('ERROR', 5000)
    machine.onEvent(evt('task.failed', 'a'))
    advance(1500)
    expect(machine.state).toBe('ERROR')
    advance(3600)
    expect(machine.state).toBe('IDLE')
  })

  it('falls back to SLEEPING after sleepAfterMs of idleness', () => {
    const { clock, advance } = createFakeClock()
    const machine = new PetStateMachine({ clock, sleepAfterMs: 5000 })
    machine.onEvent(evt('session.idle', 'a'))
    expect(machine.state).toBe('IDLE')
    advance(5000)
    // The sleep timer fires on its own (no further event required).
    expect(machine.state).toBe('SLEEPING')
  })

  it('wakes from SLEEPING on activity', () => {
    const { clock, advance } = createFakeClock()
    const machine = new PetStateMachine({ clock, sleepAfterMs: 5000 })
    advance(5000)
    expect(machine.state).toBe('SLEEPING')
    machine.onEvent(evt('tool.started', 'a'))
    expect(machine.state).toBe('WORKING')
  })

  it('suppresses duplicate transitions (no onChange spam)', () => {
    const { clock } = createFakeClock()
    const onChange = vi.fn()
    const machine = new PetStateMachine({ clock, onChange })
    machine.onEvent(evt('tool.started', 'a'))
    machine.onEvent(evt('tool.started', 'a'))
    machine.onEvent(evt('tool.started', 'a'))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
