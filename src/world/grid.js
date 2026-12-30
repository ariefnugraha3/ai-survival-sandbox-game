export const CELL = 3
export const CHUNK = 12
export const CHUNK_M = CELL * CHUNK
export const WORLD = 21
export const SIZE = WORLD * CHUNK
export const WORLD_M = SIZE * CELL
export const HOME = (WORLD - 1) / 2
export const CENTER = WORLD_M / 2
export const LEVEL_H = 3

const BUILD_MIN = (HOME - 1) * CHUNK + 3
const BUILD_MAX = (HOME + 2) * CHUNK - 4

export const isHome = (cx, cz) => Math.abs(cx - HOME) <= 1 && Math.abs(cz - HOME) <= 1
export const toCell = (v) => Math.floor(v / CELL)
export const toChunk = (v) => Math.floor(v / CHUNK_M)
export const cellMid = (g) => (g + 0.5) * CELL
// gates of the home sector stay outside the build zone so they can never be walled off
export const inBuildZone = (gx, gz) => gx >= BUILD_MIN && gx <= BUILD_MAX && gz >= BUILD_MIN && gz <= BUILD_MAX
