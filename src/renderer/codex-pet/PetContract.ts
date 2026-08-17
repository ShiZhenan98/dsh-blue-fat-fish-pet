/**
 * The Codex Pet sprite-sheet contract plus the DSH high-framerate grid format.
 *
 * Codex V1/V2 pets keep the externally-observed fixed geometry: one
 * `pet.json` manifest plus a sprite-sheet whose animation rows follow the
 * standard row order. The DSH-only `dsh-grid-v1` format uses the same row
 * order and cell size but declares a variable column count and per-action
 * frame counts/durations, so a pet can carry dozens or hundreds of frames per
 * action.
 *
 * This module is deliberately free of I/O and rendering: it only describes
 * the formats. `PetLoader` turns them into loadable frame tables.
 */

import type { CodexPetState } from '../../core/types'

/** Fixed cell dimensions of every animation frame, in pixels. */
export const CELL_WIDTH = 192
export const CELL_HEIGHT = 208

/** Number of sprite columns in the fixed Codex contract. */
export const COLUMNS = 8

/** v1 atlas has 9 rows; v2 has 11 (9 + 2 look-direction rows). */
export const ROWS_V1 = 9
export const ROWS_V2 = 11

/** The manifest fields `pet.json` is expected to declare. */
export interface PetManifest {
  id: string
  displayName?: string
  description?: string
  /** 1 selects the 8×9 layout, 2 the 8×11 layout. Absent defaults to 1. */
  spriteVersionNumber?: 1 | 2
  spritesheetPath?: string
  /** `dsh-grid-v1` selects the DSH high-framerate grid; absent means Codex. */
  format?: 'dsh-grid-v1'
  /** dsh-grid-v1 atlas file name (replaces `spritesheetPath`). */
  image?: string
  /** dsh-grid-v1 column count (one column per frame). */
  columns?: number
  /** dsh-grid-v1 cell size; defaults to the Codex 192×208. */
  cellWidth?: number
  cellHeight?: number
  /** dsh-grid-v1 per-action frame count, frame duration, and cell overrides. */
  actions?: Record<string, { frames: number; durationMs?: number; cellWidth?: number; cellHeight?: number }>
}

/**
 * One animation row: the renderer state it represents plus its per-frame
 * durations. Look-direction rows (v2) carry no timings and are excluded.
 */
export interface AnimationRow {
  state: CodexPetState
  /** Per-frame display duration in milliseconds. */
  durations: number[]
}

/**
 * Per-frame durations baked into the Codex renderer. Rows are indexed in
 * sprite-sheet row order (row 0 = `idle` … row 8 = `review`).
 */
export const ANIMATION_ROWS: readonly AnimationRow[] = [
  { state: 'idle', durations: [280, 110, 110, 140, 140, 320] },
  { state: 'running-right', durations: [120, 120, 120, 120, 120, 120, 120, 220] },
  { state: 'running-left', durations: [120, 120, 120, 120, 120, 120, 120, 220] },
  { state: 'waving', durations: [140, 140, 140, 280] },
  { state: 'jumping', durations: [140, 140, 140, 140, 280] },
  { state: 'failed', durations: [140, 140, 140, 140, 140, 140, 140, 240] },
  { state: 'waiting', durations: [150, 150, 150, 150, 150, 260] },
  { state: 'running', durations: [120, 120, 120, 120, 120, 220] },
  { state: 'review', durations: [150, 150, 150, 150, 150, 280] },
]

/** Per-frame display durations for every renderer state. */
export type AnimationDurations = Readonly<Record<CodexPetState, readonly number[]>>

/** Geometry of one action row inside an atlas. */
export interface AnimationCell {
  width: number
  height: number
  /** Top edge of the row inside the atlas, in pixels. */
  y: number
}

/** Frame counts, timings, and per-action geometry for the renderer. */
export interface AnimationSpec {
  /** Width of the largest cell; the renderer's canvas width. */
  canvasWidth: number
  /** Height of the largest cell; the renderer's canvas height. */
  canvasHeight: number
  /** Per-state cell geometry and row offset. */
  cells: Readonly<Record<CodexPetState, AnimationCell>>
  /** Frame count per state. */
  frames: Readonly<Record<CodexPetState, number>>
  /** Per-frame durations; each array length equals the state's frame count. */
  durations: AnimationDurations
}

/** Map from a renderer state to its animation row definition. */
export function animationRowFor(state: CodexPetState): AnimationRow | undefined {
  return ANIMATION_ROWS.find(row => row.state === state)
}

/** Build an animation spec over the fixed Codex rows. */
function codexAnimationSpec(): AnimationSpec {
  const frames: Partial<Record<CodexPetState, number>> = {}
  const durations: Partial<Record<CodexPetState, readonly number[]>> = {}
  const cells = {} as Record<CodexPetState, AnimationCell>
  for (let rowIndex = 0; rowIndex < ANIMATION_ROWS.length; rowIndex++) {
    const row = ANIMATION_ROWS[rowIndex] as AnimationRow
    frames[row.state] = row.durations.length
    durations[row.state] = row.durations
    cells[row.state] = { width: CELL_WIDTH, height: CELL_HEIGHT, y: rowIndex * CELL_HEIGHT }
  }
  return {
    canvasWidth: CELL_WIDTH,
    canvasHeight: CELL_HEIGHT,
    cells,
    frames: frames as Readonly<Record<CodexPetState, number>>,
    durations: durations as AnimationDurations,
  }
}

/** The fixed Codex V1/V2 animation spec (8 frames per action, contract timing). */
export const CODEX_ANIMATION_SPEC: AnimationSpec = codexAnimationSpec()

/**
 * Validate and normalize a DSH grid manifest into an animation spec.
 * @param columns - declared column count.
 * @param cellWidth - declared cell width.
 * @param cellHeight - declared cell height.
 * @param actions - declared per-action entries keyed by renderer state.
 */
export function dshGridAnimationSpec(
  columns: number,
  cellWidth: number,
  cellHeight: number,
  actions: Record<string, { frames: number; durationMs?: number; cellWidth?: number; cellHeight?: number }>,
): AnimationSpec {
  if (!Number.isInteger(columns) || columns <= 0) throw new Error('dsh-grid-v1 manifest must declare a positive integer "columns"')
  if (!Number.isInteger(cellWidth) || cellWidth <= 0) throw new Error('dsh-grid-v1 manifest must declare a positive integer "cellWidth"')
  if (!Number.isInteger(cellHeight) || cellHeight <= 0) throw new Error('dsh-grid-v1 manifest must declare a positive integer "cellHeight"')

  const frames = {} as Record<CodexPetState, number>
  const durations = {} as Record<CodexPetState, readonly number[]>
  const cells = {} as Record<CodexPetState, AnimationCell>
  let y = 0
  for (const row of ANIMATION_ROWS) {
    const entry = actions[row.state]
    if (entry === undefined || !Number.isInteger(entry.frames) || entry.frames <= 0) {
      throw new Error(`dsh-grid-v1 manifest is missing a positive frame count for action "${row.state}"`)
    }
    if (entry.frames > columns) {
      throw new Error(`dsh-grid-v1 action "${row.state}" declares ${entry.frames} frames, more than the atlas columns (${columns})`)
    }
    const duration = entry.durationMs ?? 48
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error(`dsh-grid-v1 action "${row.state}" declares an invalid durationMs`)
    }
    const actionCellWidth = entry.cellWidth ?? cellWidth
    const actionCellHeight = entry.cellHeight ?? cellHeight
    if (!Number.isInteger(actionCellWidth) || actionCellWidth <= 0) {
      throw new Error(`dsh-grid-v1 action "${row.state}" declares an invalid cellWidth`)
    }
    if (!Number.isInteger(actionCellHeight) || actionCellHeight <= 0) {
      throw new Error(`dsh-grid-v1 action "${row.state}" declares an invalid cellHeight`)
    }
    frames[row.state] = entry.frames
    durations[row.state] = new Array<number>(entry.frames).fill(duration)
    cells[row.state] = { width: actionCellWidth, height: actionCellHeight, y }
    y += actionCellHeight
  }
  return {
    canvasWidth: Math.max(...Object.values(cells).map(cell => cell.width)),
    canvasHeight: Math.max(...Object.values(cells).map(cell => cell.height)),
    cells,
    frames,
    durations,
  }
}

/**
 * Derive the pixel rectangle of frame `index` for a given state row.
 * Frames are laid out row-major, left-to-right: frame `i` occupies
 * `(i * cellWidth, rowIndex * cellHeight)`.
 */
export function frameRect(
  state: CodexPetState,
  index: number,
  spec: AnimationSpec = CODEX_ANIMATION_SPEC,
): { x: number; y: number; width: number; height: number } {
  const row = animationRowFor(state)
  if (!row) throw new Error(`Unknown Codex pet state: ${state}`)
  const frameCount = spec.frames[state]
  const cell = spec.cells[state]
  if (frameCount === undefined || cell === undefined) throw new Error(`No animation spec for state: ${state}`)
  const i = ((index % frameCount) + frameCount) % frameCount
  return { x: i * cell.width, y: cell.y, width: cell.width, height: cell.height }
}

/** Expected atlas dimensions for a given sprite version. */
export function atlasSize(version: 1 | 2): { width: number; height: number } {
  const rows = version === 2 ? ROWS_V2 : ROWS_V1
  return { width: COLUMNS * CELL_WIDTH, height: rows * CELL_HEIGHT }
}
