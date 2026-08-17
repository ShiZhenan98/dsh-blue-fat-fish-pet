import { describe, expect, it } from 'vitest'
import { PetWindow } from '../src/renderer/PetWindow'
import type { WindowBackend, WindowBackendOptions, WindowHandle, WorkArea } from '../src/renderer/backend/WindowBackend'
import type { PetFrame } from '../src/renderer/FrameDecoder'

function makeBackend(workArea?: WorkArea) {
  const handles: FakeHandle[] = []
  const backend: WindowBackend = {
    name: 'fake',
    isSupported: () => true,
    ...workArea === undefined ? {} : { getWorkArea: async () => workArea },
    async create(opts: WindowBackendOptions): Promise<WindowHandle> {
      const h = new FakeHandle(opts)
      handles.push(h)
      return h
    },
  }
  return { backend, handles }
}

class FakeHandle implements WindowHandle {
  shown = true
  destroyed = false
  constructor(readonly opts: WindowBackendOptions) {}
  present(_frame: PetFrame): void {}
  move(): void {}
  setAlwaysOnTop(): void {}
  show(): void { this.shown = true }
  hide(): void { this.shown = false }
  destroy(): void { this.destroyed = true }
}

const atlas = { width: 1536, height: 1872, rgba: new Uint8Array(1536 * 1872 * 4) }

describe('PetWindow live settings', () => {
  it('setVisible shows/hides without destroying', async () => {
    const { backend, handles } = makeBackend()
    const w = new PetWindow({ backend, atlas, scale: 1, alwaysOnTop: true, animationEnabled: false, idleFrequencySec: 20 })
    await w.open()
    expect(handles[0].shown).toBe(true)

    w.setVisible(false)
    expect(handles[0].shown).toBe(false)
    expect(handles[0].destroyed).toBe(false)

    w.setVisible(true)
    expect(handles[0].shown).toBe(true)
    await w.destroy()
  })

  it('setScale rebuilds the window at the new size', async () => {
    const { backend, handles } = makeBackend()
    const w = new PetWindow({ backend, atlas, scale: 1, alwaysOnTop: true, animationEnabled: false, idleFrequencySec: 20 })
    await w.open()
    expect(handles).toHaveLength(1)
    expect(handles[0].opts.width).toBe(192)

    await w.setScale(2)
    expect(handles).toHaveLength(2)
    expect(handles[0].destroyed).toBe(true)
    expect(handles[1].opts.width).toBe(384)
    await w.destroy()
  })

  it('loadPet rebuilds the window with the new atlas', async () => {
    const { backend, handles } = makeBackend()
    const w = new PetWindow({ backend, atlas, scale: 1, alwaysOnTop: true, animationEnabled: false, idleFrequencySec: 20 })
    await w.open()

    const atlas2 = { width: 1536, height: 1872, rgba: new Uint8Array(1536 * 1872 * 4).fill(1) }
    await w.loadPet(atlas2)
    expect(handles).toHaveLength(2)
    expect(handles[0].destroyed).toBe(true)
    await w.destroy()
  })
})

describe('PetWindow default placement', () => {
  it('places a first launch in the bottom-right of the reported work area', async () => {
    const { backend, handles } = makeBackend({ width: 1920, height: 1040 })
    const w = new PetWindow({ backend, atlas, scale: 1, alwaysOnTop: true, animationEnabled: false, idleFrequencySec: 20 })
    await w.open()
    expect(handles[0].opts.x).toBe(1920 - 192 - 24)
    expect(handles[0].opts.y).toBe(1040 - 208 - 24)
    await w.destroy()
  })

  it('keeps a supplied position over the bottom-right default', async () => {
    const { backend, handles } = makeBackend({ width: 1920, height: 1040 })
    const w = new PetWindow({
      backend,
      atlas,
      scale: 1,
      alwaysOnTop: true,
      animationEnabled: false,
      idleFrequencySec: 20,
      position: { x: 11, y: 22 },
    })
    await w.open()
    expect(handles[0].opts.x).toBe(11)
    expect(handles[0].opts.y).toBe(22)
    await w.destroy()
  })
})

describe('PetWindow drag animations', () => {
  it('plays running-left / running-right on drag move', async () => {
    const { backend, handles } = makeBackend()
    const w = new PetWindow({ backend, atlas, scale: 1, alwaysOnTop: true, animationEnabled: true, idleFrequencySec: 20 })
    await w.open()
    expect(w.currentPose).toBe('idle')

    handles[0].opts.onDragMove?.('left')
    expect(w.currentPose).toBe('running-left')

    handles[0].opts.onDragMove?.('right')
    expect(w.currentPose).toBe('running-right')
    await w.destroy()
  })

  it('returns to the semantic pose on drag end', async () => {
    const { backend, handles } = makeBackend()
    const w = new PetWindow({ backend, atlas, scale: 1, alwaysOnTop: true, animationEnabled: true, idleFrequencySec: 20 })
    await w.open()
    w.setState('THINKING')
    expect(w.currentPose).toBe('running')

    handles[0].opts.onDragMove?.('left')
    expect(w.currentPose).toBe('running-left')

    handles[0].opts.onDragEnd?.()
    expect(w.currentPose).toBe('running') // THINKING → running
    await w.destroy()
  })

  it('defers a semantic state change until drag ends', async () => {
    const { backend, handles } = makeBackend()
    const w = new PetWindow({ backend, atlas, scale: 1, alwaysOnTop: true, animationEnabled: true, idleFrequencySec: 20 })
    await w.open()

    handles[0].opts.onDragMove?.('right')
    expect(w.currentPose).toBe('running-right')

    // A task event lands mid-drag; the pose must not be clobbered yet.
    w.setState('WAITING_FOR_USER')
    expect(w.currentPose).toBe('running-right')

    handles[0].opts.onDragEnd?.()
    expect(w.currentPose).toBe('waiting') // WAITING_FOR_USER → waiting
    await w.destroy()
  })
})
