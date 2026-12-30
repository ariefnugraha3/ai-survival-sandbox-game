export const CELL = 3
export const CHUNK = 12
export const CHUNK_M = CELL * CHUNK
export const WORLD = 90
export const SIZE = WORLD * CHUNK
export const WORLD_M = SIZE * CELL
// the camp lies on the lawn south of monas
export const HOME_X = 36
export const HOME_Z = 41
export const CENTER_X = (HOME_X + 0.5) * CHUNK_M
export const CENTER_Z = (HOME_Z + 0.5) * CHUNK_M
export const LEVEL_H = 3
// city buildings: shop floor, then regular storeys
export const GROUND_FLOOR = 4.2
export const STOREY = 3
// the carriageway lies a curb lower than everything else, only for the eye
export const CURB = 0.12

const range = (home) => [(home - 1) * CHUNK + 3, (home + 2) * CHUNK - 4]
const [X0, X1] = range(HOME_X)
const [Z0, Z1] = range(HOME_Z)

export const isHome = (cx, cz) => Math.abs(cx - HOME_X) <= 1 && Math.abs(cz - HOME_Z) <= 1
export const toCell = (v) => Math.floor(v / CELL)
export const toChunk = (v) => Math.floor(v / CHUNK_M)
export const cellMid = (g) => (g + 0.5) * CELL
// gates of the home sector stay outside the build zone so they can never be walled off
export const inBuildZone = (gx, gz) => gx >= X0 && gx <= X1 && gz >= Z0 && gz <= Z1
