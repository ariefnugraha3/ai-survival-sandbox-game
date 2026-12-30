export const CELL = 3
export const CHUNK = 12
export const CHUNK_M = CELL * CHUNK
export const WORLD = 21
export const SIZE = WORLD * CHUNK
export const WORLD_M = SIZE * CELL
export const HOME = (WORLD - 1) / 2
export const CENTER = WORLD_M / 2
export const LEVEL_H = 3
// city buildings: shop floor, then regular storeys
export const GROUND_FLOOR = 4.2
export const STOREY = 3
// the carriageway lies a curb lower than everything else, only for the eye
export const CURB = 0.12
export const ROAD0 = 16.2
export const ROAD1 = 22.8

const BUILD_MIN = (HOME - 1) * CHUNK + 3
const BUILD_MAX = (HOME + 2) * CHUNK - 4

export const isHome = (cx, cz) => Math.abs(cx - HOME) <= 1 && Math.abs(cz - HOME) <= 1
export const toCell = (v) => Math.floor(v / CELL)
export const toChunk = (v) => Math.floor(v / CHUNK_M)
export const cellMid = (g) => (g + 0.5) * CELL
// gates of the home sector stay outside the build zone so they can never be walled off
export const inBuildZone = (gx, gz) => gx >= BUILD_MIN && gx <= BUILD_MAX && gz >= BUILD_MIN && gz <= BUILD_MAX

// x and z in metres inside the chunk
export function onRoad(L, x, z) {
  if (L.home) return false
  const a = x > ROAD0 && x < ROAD1
  const b = z > ROAD0 && z < ROAD1
  if (!L.hall) return a || b
  return (a && (z < 7.5 || z > 28.5)) || (b && (x < 7.5 || x > 28.5))
}
