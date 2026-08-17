/**
 * Data-driven frame scheduler.
 *
 * Given a loaded atlas and a scale, it plays the current Codex animation
 * state's frames at the contract's per-frame durations and emits finished
 * frames via an `onFrame` callback. The timer runs only while playing; when
 * stopped, no work is scheduled (near-zero idle CPU).
 */

import type { CodexPetState } from '../core/types'
import { CODEX_ANIMATION_SPEC, type AnimationSpec } from './codex-pet/PetContract'
import { padFrame, scaleFrame, sliceFrame, type AtlasBuffer, type PetFrame } from './FrameDecoder'

export interface AnimationClock {
  now(): number
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

const realClock: AnimationClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export interface AnimationControllerOptions {
  atlas: AtlasBuffer
  scale: number
  clock?: AnimationClock
  onFrame?: (frame: PetFrame) => void
  /** Frame counts and timings; defaults to the fixed Codex contract. */
  spec?: AnimationSpec
}

export class AnimationController {
  private readonly clock: AnimationClock
  private readonly atlas: AtlasBuffer
  private readonly scale: number
  private readonly onFrame: ((frame: PetFrame) => void) | undefined
  private readonly spec: AnimationSpec

  private state: CodexPetState = 'idle'
  private frameIndex = 0
  private playing = false
  private timer: unknown | undefined
  private resumeState: CodexPetState | undefined
  private disposed = false

  constructor(options: AnimationControllerOptions) {
    this.clock = options.clock ?? realClock
    this.atlas = options.atlas
    this.scale = options.scale
    this.onFrame = options.onFrame
    this.spec = options.spec ?? CODEX_ANIMATION_SPEC
  }

  get currentState(): CodexPetState {
    return this.state
  }

  /** Switch the looping animation. Restarts from the first frame. */
  setState(state: CodexPetState): void {
    if (this.state === state && this.playing) return
    this.state = state
    this.frameIndex = 0
    this.resumeState = undefined
    this.scheduleNext()
  }

  /** Play a transient state once, then return to `resume` (used for idle variations). */
  playTransient(state: CodexPetState, resume: CodexPetState): void {
    this.state = state
    this.frameIndex = 0
    this.resumeState = resume
    this.scheduleNext()
  }

  start(): void {
    if (this.playing || this.disposed) return
    this.playing = true
    this.frameIndex = 0
    this.scheduleNext()
  }

  stop(): void {
    this.playing = false
    if (this.timer !== undefined) {
      this.clock.clearTimeout(this.timer)
      this.timer = undefined
    }
  }

  private emitCurrent(): void {
    try {
      const frame = sliceFrame(this.atlas, this.state, this.frameIndex, this.spec)
      const scaled = this.scale === 1 ? frame : scaleFrame(frame, this.scale)
      const canvas = padFrame(
        scaled,
        Math.max(1, Math.round(this.spec.canvasWidth * this.scale)),
        Math.max(1, Math.round(this.spec.canvasHeight * this.scale)),
      )
      this.onFrame?.(canvas)
    } catch (error) {
      // A bad frame must not kill the animation loop.
      if (typeof console !== 'undefined') console.warn('[desktop-pet] frame error:', (error as Error)?.message)
    }
  }

  private scheduleNext(): void {
    if (!this.playing || this.disposed) return
    if (this.timer !== undefined) this.clock.clearTimeout(this.timer)

    const durations = this.spec.durations[this.state]
    if (durations === undefined || durations.length === 0) return
    const frameCount = this.spec.frames[this.state]
    if (frameCount === undefined || frameCount <= 0) return
    const duration = durations[this.frameIndex % durations.length] ?? 150

    this.emitCurrent()

    this.timer = this.clock.setTimeout(() => {
      this.timer = undefined
      if (!this.playing || this.disposed) return

      this.frameIndex = (this.frameIndex + 1) % frameCount
      if (this.resumeState !== undefined && this.frameIndex === 0) {
        // The transient has looped once; return to the resume pose.
        this.state = this.resumeState
        this.resumeState = undefined
      }
      this.scheduleNext()
    }, duration)
  }

  dispose(): void {
    this.disposed = true
    this.stop()
  }
}
