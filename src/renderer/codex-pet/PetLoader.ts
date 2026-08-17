/**
 * Loads a Codex-style pet directory into a raw RGBA atlas.
 *
 * The loader knows the two on-disk contracts: the fixed Codex sheet
 * (`pet.json` + `spritesheet.webp`, V1/V2) and the DSH high-framerate grid
 * (`format: "dsh-grid-v1"`, one wide PNG with a variable number of frame
 * columns per action row). It returns an in-memory atlas plus the manifest
 * and the animation spec; frame slicing is the renderer's concern via
 * {@link PetContract.frameRect}.
 *
 * `sharp` is imported lazily so this module can be loaded in tests (and on
 * systems where the pet renderer is disabled) without pulling in the native
 * codec until an image is actually decoded.
 */

import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
  ANIMATION_ROWS,
  atlasSize,
  CELL_WIDTH,
  CODEX_ANIMATION_SPEC,
  dshGridAnimationSpec,
  type AnimationSpec,
  type PetManifest,
} from './PetContract'

/** Decodes an image file into a premultiplied-free raw RGBA buffer. */
export type AtlasDecoder = (path: string) => Promise<{ rgba: Uint8Array; width: number; height: number }>

export interface LoadedPet {
  manifest: PetManifest
  /** `codex` for Codex V1/V2 pets, `dsh-grid-v1` for the DSH wide grid. */
  format: 'codex' | 'dsh-grid-v1'
  /** Codex sprite version; kept as 1 for dsh-grid-v1 manifests without one. */
  version: 1 | 2
  atlasWidth: number
  atlasHeight: number
  /** RGBA bytes, `atlasWidth * atlasHeight * 4` in length. */
  rgba: Uint8Array
  /** Frame counts and timings the renderer uses to slice this atlas. */
  animation: AnimationSpec
}

export interface PetLoadOptions {
  /** Override the image decoder (injected for tests). Defaults to sharp. */
  decoder?: AtlasDecoder
  /** Directory containing `pet.json`; defaults to `process.cwd()`. */
  directory?: string
}

/** Default decoder backed by `sharp` (lazily imported). */
export const sharpDecoder: AtlasDecoder = async (path) => {
  const { default: sharp } = await import('sharp')
  const { data, info } = await sharp(path)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { rgba: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height }
}

function parseString(record: Record<string, unknown>, field: string, what: string): string {
  if (typeof record[field] !== 'string' || record[field].length === 0) {
    throw new Error(`pet.json is missing a string "${field}" field (${what})`)
  }
  return record[field]
}

function parseManifest(raw: string): PetManifest {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch (error) {
    throw new Error(`pet.json is not valid JSON: ${(error as Error).message}`)
  }
  if (typeof value !== 'object' || value === null) {
    throw new Error('pet.json must be a JSON object')
  }
  const record = value as Record<string, unknown>
  const id = parseString(record, 'id', 'pet id')
  const format = record.format === 'dsh-grid-v1' ? 'dsh-grid-v1' as const : undefined

  if (format === 'dsh-grid-v1') {
    const image = parseString(record, 'image', 'dsh-grid-v1 atlas image')
    const actions = record.actions
    if (typeof actions !== 'object' || actions === null || Array.isArray(actions)) {
      throw new Error('pet.json dsh-grid-v1 manifest must declare an "actions" object')
    }
    return {
      id,
      displayName: typeof record.displayName === 'string' ? record.displayName : undefined,
      description: typeof record.description === 'string' ? record.description : undefined,
      format,
      image,
      columns: record.columns as number | undefined,
      cellWidth: record.cellWidth as number | undefined,
      cellHeight: record.cellHeight as number | undefined,
      actions: actions as Record<string, { frames: number; durationMs?: number; cellWidth?: number; cellHeight?: number }>,
    }
  }

  const spritesheetPath = parseString(record, 'spritesheetPath', 'Codex sprite sheet')
  const version = record.spriteVersionNumber === 2 ? 2 : 1
  return {
    id,
    displayName: typeof record.displayName === 'string' ? record.displayName : undefined,
    description: typeof record.description === 'string' ? record.description : undefined,
    spriteVersionNumber: version,
    spritesheetPath,
  }
}

/** Resolve and validate the codex atlas against the fixed contract. */
async function loadCodex(
  directory: string,
  manifest: PetManifest,
  decoder: AtlasDecoder,
): Promise<LoadedPet> {
  const version = manifest.spriteVersionNumber ?? 1
  const sheetPath = resolve(directory, manifest.spritesheetPath as string)
  const { rgba, width, height } = await decoder(sheetPath)
  const expected = atlasSize(version)
  if (width !== expected.width) {
    throw new Error(
      `Sprite sheet width ${width} does not match the ${CELL_WIDTH}px × ${expected.width / CELL_WIDTH} column contract (expected ${expected.width})`,
    )
  }
  if (height < expected.height) {
    throw new Error(
      `Sprite sheet height ${height} is smaller than the v${version} contract height ${expected.height}`,
    )
  }
  return { manifest, format: 'codex', version, atlasWidth: width, atlasHeight: height, rgba, animation: CODEX_ANIMATION_SPEC }
}

/** Resolve and validate the DSH wide grid against its declared animation spec. */
async function loadDshGrid(
  directory: string,
  manifest: PetManifest,
  decoder: AtlasDecoder,
): Promise<LoadedPet> {
  const cellWidth = manifest.cellWidth ?? CELL_WIDTH
  const cellHeight = manifest.cellHeight ?? 208
  const columns = manifest.columns
  const actions = manifest.actions
  if (!Number.isInteger(columns) || (columns as number) <= 0) {
    throw new Error('pet.json dsh-grid-v1 manifest must declare a positive integer "columns"')
  }
  if (typeof actions !== 'object' || actions === null) {
    throw new Error('pet.json dsh-grid-v1 manifest must declare an "actions" object')
  }
  const animation = dshGridAnimationSpec(columns as number, cellWidth, cellHeight, actions)

  const sheetPath = resolve(directory, manifest.image as string)
  const { rgba, width, height } = await decoder(sheetPath)
  let expectedWidth = 0
  let expectedHeight = 0
  for (const row of ANIMATION_ROWS) {
    const cell = animation.cells[row.state]
    expectedWidth = Math.max(expectedWidth, animation.frames[row.state] * cell.width)
    expectedHeight = Math.max(expectedHeight, cell.y + cell.height)
  }
  if (width !== expectedWidth) {
    throw new Error(`dsh-grid-v1 atlas width ${width} does not match the declared rows (expected ${expectedWidth})`)
  }
  if (height < expectedHeight) {
    throw new Error(`dsh-grid-v1 atlas height ${height} is smaller than the required ${expectedHeight}`)
  }
  return { manifest, format: 'dsh-grid-v1', version: 1, atlasWidth: width, atlasHeight: height, rgba, animation }
}

/**
 * Load and decode a pet directory.
 *
 * @param options - loader options; `directory` is where `pet.json` lives.
 * @returns the decoded atlas, manifest, and animation spec.
 */
export async function loadPet(options: PetLoadOptions = {}): Promise<LoadedPet> {
  const directory = resolve(options.directory ?? process.cwd())
  const decoder = options.decoder ?? sharpDecoder
  const manifestRaw = await readFile(join(directory, 'pet.json'), 'utf8')
  const manifest = parseManifest(manifestRaw)

  if (manifest.format === 'dsh-grid-v1') {
    return loadDshGrid(directory, manifest, decoder)
  }
  return loadCodex(directory, manifest, decoder)
}
