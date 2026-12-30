import { createRng, hash, hash01 } from '../core/rng.js'
import { along, eachChunk, medianAt, nodeCount, pieces, place, railIndex, riverIndex, stations, clash, tollIndex, zoneOfChunk } from './city.js'
import { WORLD, isHome, toChunk } from './grid.js'

const none = []

// what a city shift changes: the streets stay, the barricades on them move.
// a spanning tree over all junctions keeps every street reachable
export function createRegion(seed, epoch) {
  const parent = Int32Array.from({ length: nodeCount }, (_, i) => i)
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  const rng = createRng(hash(seed, epoch, 77))
  const blocks = new Map()
  const at = {}
  const put = (road, s, o, w, d, extra, turn = 0) => {
    along(road, s, at)
    const [x, z] = [at.x - at.tz * o, at.z + at.tx * o]
    const B = place(x, z, Math.atan2(at.tx, at.tz) + turn, w, d, { t: 'block', seed: rng.int(1, 1e9), ...extra })
    if (riverIndex.dist(x, z) < 9 || railIndex.dist(x, z) < 8 || tollIndex.dist(x, z) < 1 || stations.some((l) => clash(l, B, 4))) return
    B.own = toChunk(z) * WORLD + toChunk(x)
    eachChunk(B, (i) => (blocks.has(i) ? blocks.get(i).push(B) : blocks.set(i, [B])))
  }
  for (const p of rng.shuffle([...pieces])) {
    const [a, b] = [find(p.a), find(p.b)]
    const needed = a !== b
    parent[a] = b
    const { road } = p
    const room = p.s1 - p.s0
    const [roll, s] = [rng.next(), p.s + rng.range(-0.25, 0.25) * room]
    if (room < 16) continue
    if (road.rank === 3) {
      // checkpoints leave one half of a large road open
      if (road.cls !== 'raya' || roll > 0.4 || !medianAt(road, s)) continue
      const side = rng.pick([-1, 1])
      for (let i = 0; i < 3; i++) put(road, s + (i % 2) * 4, side * (3.1 + i * 3.2), 3, 0.7, { kind: 'jersey', h: 1.1 })
      if (rng.chance(0.5)) put(road, s + 9, side * 6, 6, 2.4, { kind: 'container', h: 2.6, n: 1 })
    } else if (!needed && roll < 0.55) {
      const w = road.outer * 2 + 0.6
      const n = road.rank > 1 ? 2 : 1
      const h = 2.6 * rng.int(1, 2)
      for (let i = 0; i < n; i++) put(road, s, ((i + 0.5) / n - 0.5) * w, w / n, 2.4, { kind: 'container', h, n: Math.round(h / 2.6) })
    } else if (roll > 0.86 && road.rank > 1) put(road, s, rng.pick([-1, 1]) * 1.8, 3, 0.7, { kind: 'jersey', h: 1.1 })
  }

  const district = (cx, cz) => (isHome(cx, cz) ? 0 : zoneOfChunk(cx, cz).kind)
  return {
    seed,
    epoch,
    district,
    blocksIn: (cx, cz) => blocks.get(cz * WORLD + cx) ?? none,
    gas: (cx, cz) => !isHome(cx, cz) && zoneOfChunk(cx, cz).kind === 3 && hash01(seed, epoch, cx, cz, 31) < 0.5,
  }
}
