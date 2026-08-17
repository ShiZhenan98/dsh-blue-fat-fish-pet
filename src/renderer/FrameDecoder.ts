/**
 * Pure frame slicing and scaling.
 *
 * Converts a decoded Codex atlas into individual frames at the requested
 * display scale. Everything here is deterministic and unit-testable; the
 * window backends only receive a finished {@link PetFrame} to present.
 */

import { CELL_HEIGHT, CELL_WIDTH, CODEX_ANIMATION_SPEC, frameRect, type AnimationSpec } from './codex-pet/PetContract'
import type { CodexPetState } from '../core/types'

export interface AtlasBuffer {
  width: number
  height: number
  /** RGBA bytes, `width * height * 4` in length. */
  rgba: Uint8Array
}

export interface PetFrame {
  width: number
  height: number
  /** RGBA bytes, `width * height * 4` in length. */
  rgba: Uint8Array
}

/**
 * Extract one cell (a single animation frame) from an atlas.
 */
export function sliceFrame(
  atlas: AtlasBuffer,
  state: CodexPetState,
  index: number,
  spec: AnimationSpec = CODEX_ANIMATION_SPEC,
): PetFrame {
  const rect = frameRect(state, index, spec)
  if (rect.x + rect.width > atlas.width || rect.y + rect.height > atlas.height) {
    throw new Error(`Frame ${state}:${index} is outside atlas bounds`)
  }
  const out = new Uint8Array(rect.width * rect.height * 4)
  for (let row = 0; row < rect.height; row++) {
    const srcStart = ((rect.y + row) * atlas.width + rect.x) * 4
    const dstStart = row * rect.width * 4
    out.set(atlas.rgba.subarray(srcStart, srcStart + rect.width * 4), dstStart)
  }
  return { width: rect.width, height: rect.height, rgba: out }
}

/**
 * Composite a frame onto a transparent canvas, bottom-center aligned.
 * Frames from smaller action cells keep their position on the shared window
 * canvas; frames already at canvas size return unchanged.
 */
export function padFrame(frame: PetFrame, canvasWidth: number, canvasHeight: number): PetFrame {
  if (frame.width === canvasWidth && frame.height === canvasHeight) return frame
  const out = new Uint8Array(canvasWidth * canvasHeight * 4)
  const offsetX = Math.max(0, Math.round((canvasWidth - frame.width) / 2))
  const offsetY = Math.max(0, canvasHeight - frame.height)
  for (let row = 0; row < frame.height; row++) {
    const srcStart = row * frame.width * 4
    const dstStart = ((offsetY + row) * canvasWidth + offsetX) * 4
    out.set(frame.rgba.subarray(srcStart, srcStart + frame.width * 4), dstStart)
  }
  return { width: canvasWidth, height: canvasHeight, rgba: out }
}

/**
 * Nearest-neighbor scale an RGBA frame to a new integer size.
 * Keeps the backend dumb: it receives pixels already at display size.
 */
export function scaleFrame(frame: PetFrame, scale: number): PetFrame {
  if (scale <= 0) throw new Error(`Invalid scale: ${scale}`)
  if (scale === 1) return frame
  const width = Math.max(1, Math.round(frame.width * scale))
  const height = Math.max(1, Math.round(frame.height * scale))
  const out = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const srcY = Math.min(frame.height - 1, Math.floor((y * frame.height) / height))
    for (let x = 0; x < width; x++) {
      const srcX = Math.min(frame.width - 1, Math.floor((x * frame.width) / width))
      const src = (srcY * frame.width + srcX) * 4
      const dst = (y * width + x) * 4
      out[dst] = frame.rgba[src]
      out[dst + 1] = frame.rgba[src + 1]
      out[dst + 2] = frame.rgba[src + 2]
      out[dst + 3] = frame.rgba[src + 3]
    }
  }
  return { width, height, rgba: out }
}

/** The Codex contract's fixed base dimensions. */
export const BASE_CELL = { width: CELL_WIDTH, height: CELL_HEIGHT } as const

/**
 * Convert straight (non-premultiplied) RGBA into premultiplied BGRA, the byte
 * order Win32 `UpdateLayeredWindow(ULW_ALPHA)` expects on little-endian.
 * This is a pure, testable transform kept out of the backend.
 */
export function rgbaToPremultipliedBgra(frame: PetFrame): Uint8Array {
  const out = new Uint8Array(frame.rgba.length)
  rgbaToPremultipliedBgraInto(frame, out)
  return out
}

/**
 * Same conversion, writing into a caller-provided `out` buffer (which must be
 * at least `frame.rgba.length` bytes). The backend pre-allocates `out` once and
 * reuses it across frames, so the hot render path performs no per-frame
 * allocation.
 */
export function rgbaToPremultipliedBgraInto(frame: PetFrame, out: Uint8Array): void {
  const pixels = frame.width * frame.height
  for (let i = 0; i < pixels; i++) {
    const src = i * 4
    const r = frame.rgba[src]
    const g = frame.rgba[src + 1]
    const b = frame.rgba[src + 2]
    const a = frame.rgba[src + 3]
    const premultiply = (v: number) => Math.round((v * a) / 255)
    out[src] = premultiply(b)
    out[src + 1] = premultiply(g)
    out[src + 2] = premultiply(r)
    out[src + 3] = a
  }
}
