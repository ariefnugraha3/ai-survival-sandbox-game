import { createRng, hash, hash01 } from '../core/rng.js'
import { HOME, WORLD, isHome } from './grid.js'

export const EDGE = { CLOSED: 0, GATE: 1, OPEN: 2 }
const TAU = Math.PI * 2

// a spanning tree over every chunk keeps the whole map reachable after each city shift
export function createRegion(seed, epoch) {
  const id = (x, z) => z * WORLD + x
  const westEdges = new Uint8Array(WORLD * WORLD)
  const northEdges = new Uint8Array(WORLD * WORLD)
  const parent = Int32Array.from({ length: WORLD * WORLD }, (_, i) => i)
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  const join = (a, b) => {
    a = find(a)
    b = find(b)
    if (a === b) return false
    parent[a] = b
    return true
  }

  const rng = createRng(hash(seed, epoch, 77))
  const rest = []
  const place = (north, x, z, type) => ((north ? northEdges : westEdges)[id(x, z)] = type)

  for (let z = 0; z < WORLD; z++) {
    for (let x = 0; x < WORLD; x++) {
      for (const north of [false, true]) {
        const ox = north ? x : x - 1
        const oz = north ? z - 1 : z
        if (ox < 0 || oz < 0) continue
        const inside = isHome(x, z) + isHome(ox, oz)
        if (!inside) rest.push([north, x, z, id(ox, oz)])
        else {
          place(north, x, z, inside === 2 ? EDGE.OPEN : EDGE.GATE)
          join(id(x, z), id(ox, oz))
        }
      }
    }
  }
  for (const [north, x, z, other] of rng.shuffle(rest)) {
    const roll = rng.next()
    const needed = join(id(x, z), other)
    place(north, x, z, needed ? (roll < 0.5 ? EDGE.OPEN : EDGE.GATE) : roll < 0.32 ? EDGE.CLOSED : roll < 0.6 ? EDGE.GATE : EDGE.OPEN)
  }

  const spin = hash01(seed, 5) * TAU
  const district = (cx, cz) => {
    if (isHome(cx, cz)) return 0
    const angle = Math.atan2(cz - HOME, cx - HOME) + spin + (hash01(seed, cx, cz, 9) - 0.5) * 0.45
    return 1 + Math.floor((((angle % TAU) + TAU) % TAU) / (TAU / 3)) % 3
  }

  return {
    seed,
    epoch,
    district,
    west: (cx, cz) => westEdges[id(cx, cz)],
    north: (cx, cz) => northEdges[id(cx, cz)],
    gas: (cx, cz) => district(cx, cz) === 3 && hash01(seed, epoch, cx, cz, 31) < 0.6,
  }
}
