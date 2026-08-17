import { describe, expect, it } from 'vitest'
import { loadPet } from '../src/renderer/codex-pet/PetLoader'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** A decoder stub that returns a 1536×1872 atlas (v1) without sharp. */
function fakeDecoder(width: number, height: number) {
  return async () => ({ rgba: new Uint8Array(width * height * 4), width, height })
}

function makePetDir() {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-pet-'))
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'pet.json'),
    JSON.stringify({ id: 'test', spritesheetPath: 'sheet.webp', spriteVersionNumber: 1 }),
  )
  return dir
}

describe('loadPet', () => {
  it('loads a v1 pet manifest and atlas', async () => {
    const dir = makePetDir()
    const loaded = await loadPet({ directory: dir, decoder: fakeDecoder(1536, 1872) })
    expect(loaded.manifest.id).toBe('test')
    expect(loaded.version).toBe(1)
    expect(loaded.atlasWidth).toBe(1536)
    expect(loaded.atlasHeight).toBe(1872)
    expect(loaded.rgba.length).toBe(1536 * 1872 * 4)
    expect(loaded.format).toBe('codex')
  })

  it('loads a dsh-grid-v1 high-framerate manifest and atlas', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-pet-'))
    const actions = Object.fromEntries([
      'idle', 'running-right', 'running-left', 'waving', 'jumping', 'failed', 'waiting', 'running', 'review',
    ].map(state => [state, { frames: 3, durationMs: 48 }]))
    writeFileSync(join(dir, 'pet.json'), JSON.stringify({
      id: 'grid',
      format: 'dsh-grid-v1',
      image: 'atlas.png',
      columns: 3,
      cellWidth: 192,
      cellHeight: 208,
      actions,
    }))
    const loaded = await loadPet({ directory: dir, decoder: fakeDecoder(3 * 192, 9 * 208) })
    expect(loaded.format).toBe('dsh-grid-v1')
    expect(loaded.animation.frames.idle).toBe(3)
    expect(loaded.animation.durations.idle).toEqual([48, 48, 48])
    expect(loaded.animation.frames.review).toBe(3)
  })

  it('rejects a dsh-grid-v1 manifest missing an action', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-pet-'))
    writeFileSync(join(dir, 'pet.json'), JSON.stringify({
      id: 'grid',
      format: 'dsh-grid-v1',
      image: 'atlas.png',
      columns: 3,
      cellWidth: 192,
      cellHeight: 208,
      actions: { idle: { frames: 3, durationMs: 48 } },
    }))
    await expect(loadPet({ directory: dir, decoder: fakeDecoder(576, 1872) })).rejects.toThrow(/running-right/)
  })

  it('rejects a sprite sheet whose width breaks the contract', async () => {
    const dir = makePetDir()
    await expect(loadPet({ directory: dir, decoder: fakeDecoder(1000, 1872) })).rejects.toThrow(/width/)
  })

  it('rejects a manifest missing id', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-pet-'))
    writeFileSync(join(dir, 'pet.json'), JSON.stringify({ spritesheetPath: 'sheet.webp' }))
    await expect(loadPet({ directory: dir, decoder: fakeDecoder(1536, 1872) })).rejects.toThrow(/id/)
  })

  it('defaults spriteVersionNumber to 1 when absent', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-pet-'))
    writeFileSync(join(dir, 'pet.json'), JSON.stringify({ id: 'v1', spritesheetPath: 'sheet.webp' }))
    const loaded = await loadPet({ directory: dir, decoder: fakeDecoder(1536, 1872) })
    expect(loaded.version).toBe(1)
  })
})
