import { createRng, hash } from '../core/rng.js'
import { ORIGIN, ROADS, SCALE, landmarks as places, outline, parks as greens, rails as railData, rivers as riverData, roads as roadData, stations as stationData, toll as tollData, zones as zoneData } from '../data/jakarta.js'
import { CHUNK_M, GROUND_FLOOR, HOME_X, HOME_Z, STOREY, WORLD, isHome, toChunk } from './grid.js'

// everything about the city that never changes, the same on the main thread and in the worker

export const toWorld = (px, py) => [(px - ORIGIN[0]) * SCALE, (py - ORIGIN[1]) * SCALE]
export const FAR = 20
const N = WORLD * WORLD

const pairs = (flat) => {
  const out = []
  for (let i = 0; i < flat.length; i += 2) out.push(toWorld(flat[i], flat[i + 1]))
  return out
}
const ringOf = ([cx, cy, a, b, turn = 0]) => {
  const n = 28
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * Math.PI * 2
    const [u, v] = [Math.cos(t) * a, Math.sin(t) * b]
    return toWorld(cx + u * Math.cos(turn) - v * Math.sin(turn), cy + u * Math.sin(turn) + v * Math.cos(turn))
  })
}
// rounds every bend, r is how far before the corner the curve begins
const smooth = (pts, r) => {
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]]
    const [la, lc] = [Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(c[0] - b[0], c[1] - b[1])]
    const cos = ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / (la * lc)
    if (cos < -0.996) {
      out.push(b)
      continue
    }
    const cut = Math.min(r, la * 0.48, lc * 0.48)
    const p = [b[0] + ((a[0] - b[0]) / la) * cut, b[1] + ((a[1] - b[1]) / la) * cut]
    const q = [b[0] + ((c[0] - b[0]) / lc) * cut, b[1] + ((c[1] - b[1]) / lc) * cut]
    const steps = cos < -0.9 ? 2 : cos < -0.5 ? 3 : 5
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const [u, v, w] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t]
      out.push([p[0] * u + b[0] * v + q[0] * w, p[1] * u + b[1] * v + q[1] * w])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

// a line with its running length, segments never have length zero
function trace(points, props) {
  const pts = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.05)
  const at = [0]
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return { pts, at, total: at[at.length - 1], ...props }
}
// place, direction and segment at a running length
export function along(line, s, out = {}) {
  const { pts, at } = line
  let i = 1
  if (at.length > 12) {
    let hi = at.length - 1
    while (i < hi) {
      const m = (i + hi) >> 1
      at[m] < s ? (i = m + 1) : (hi = m)
    }
  } else while (i < at.length - 1 && at[i] < s) i++
  const [a, b] = [pts[i - 1], pts[i]]
  const l = at[i] - at[i - 1]
  const t = (s - at[i - 1]) / l
  out.tx = (b[0] - a[0]) / l
  out.tz = (b[1] - a[1]) / l
  out.x = a[0] + (b[0] - a[0]) * t
  out.z = a[1] + (b[1] - a[1]) * t
  return out
}

export const roads = roadData.map(([name, cls, pts], id) => {
  const K = ROADS[cls]
  const line = pts.ring ? ringOf(pts.ring) : smooth(pairs(pts), { raya: 26, jalan: 11, gang: 5, ramp: 12 }[cls])
  return trace(line, { id, name, cls, ...K, outer: K.half + K.walk, closed: !!pts.ring, gaps: [] })
})
export const rivers = riverData.map(([name, half, pts], id) => trace(smooth(pairs(pts), 9 + half * 1.6), { id, name, half, outer: half + 1.2 }))
export const RAIL_HALF = 3.7
export const DECK_HALF = 4.4
export const DECK_Y = 7.4
export const rails = railData.map(({ name, up, pts }, id) => trace(smooth(pairs(pts), 40), { id, name, up: !!up, half: up ? DECK_HALF : RAIL_HALF, outer: up ? DECK_HALF : RAIL_HALF }))
export const toll = trace(smooth(pairs(tollData.pts), 30), { name: tollData.name, half: 8.4 })
export const TOLL_Y = 8.6

// lines are looked up chunk by chunk, each entry is good for distances up to FAR
class Index {
  constructor(lines) {
    this.lines = lines
    this.cells = new Array(N)
    this.hit = null
    this.s = 0
    this.off = 0
    for (const line of lines) {
      const reach = FAR + line.outer
      for (let i = 1; i < line.pts.length; i++) {
        const [a, b] = [line.pts[i - 1], line.pts[i]]
        const seg = { ax: a[0], az: a[1], dx: b[0] - a[0], dz: b[1] - a[1], inv: 1 / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), len: line.at[i] - line.at[i - 1], line, s: line.at[i - 1], half: line.half, outer: line.outer }
        const [x0, x1] = [toChunk(Math.min(a[0], b[0]) - reach), toChunk(Math.max(a[0], b[0]) + reach)]
        const [z0, z1] = [toChunk(Math.min(a[1], b[1]) - reach), toChunk(Math.max(a[1], b[1]) + reach)]
        for (let z = Math.max(0, z0); z <= Math.min(WORLD - 1, z1); z++) {
          for (let x = Math.max(0, x0); x <= Math.min(WORLD - 1, x1); x++) {
            // rough distance from the chunk to the segment
            const [mx, mz] = [(x + 0.5) * CHUNK_M, (z + 0.5) * CHUNK_M]
            const t = Math.min(1, Math.max(0, ((mx - a[0]) * seg.dx + (mz - a[1]) * seg.dz) * seg.inv))
            if (Math.hypot(a[0] + seg.dx * t - mx, a[1] + seg.dz * t - mz) > reach + CHUNK_M * 0.71) continue
            ;(this.cells[z * WORLD + x] ??= []).push(seg)
          }
        }
      }
    }
  }

  near(x, z) {
    const [cx, cz] = [toChunk(x), toChunk(z)]
    return cx < 0 || cz < 0 || cx >= WORLD || cz >= WORLD ? null : this.cells[cz * WORLD + cx]
  }

  // distance to the edge of the closest line, negative inside. wide measures from the outer edge
  dist(x, z, wide = false, skip = -1) {
    let best = FAR
    this.hit = null
    const list = this.near(x, z)
    if (!list) return best
    for (const g of list) {
      if (g.line.id === skip) continue
      const [px, pz] = [x - g.ax, z - g.az]
      const t = Math.min(1, Math.max(0, (px * g.dx + pz * g.dz) * g.inv))
      const [ox, oz] = [px - g.dx * t, pz - g.dz * t]
      const d = Math.sqrt(ox * ox + oz * oz) - (wide ? g.outer : g.half)
      if (d >= best) continue
      best = d
      this.hit = g.line
      this.s = g.s + g.len * t
      this.off = (px * -g.dz + pz * g.dx) / g.len
    }
    return best
  }
}
export const roadIndex = new Index(roads)
export const riverIndex = new Index(rivers)
export const railIndex = new Index(rails)
export const tollIndex = new Index([{ ...toll, id: 0, outer: toll.half }])

const ROUND = 5
const soft = (a, b) => {
  const h = Math.max(ROUND - Math.abs(a - b), 0) / ROUND
  return Math.min(a, b) - h * h * ROUND * 0.25
}
const perRoad = new Map()
// distances with rounded street corners: curb, back edge of the sidewalk, curb of the asphalt roads alone
export function streetAt(x, z, out) {
  out[0] = out[1] = out[2] = FAR
  const list = roadIndex.near(x, z)
  if (!list) return out
  perRoad.clear()
  for (const g of list) {
    const [px, pz] = [x - g.ax, z - g.az]
    const t = Math.min(1, Math.max(0, (px * g.dx + pz * g.dz) * g.inv))
    const [ox, oz] = [px - g.dx * t, pz - g.dz * t]
    const d = Math.sqrt(ox * ox + oz * oz)
    const old = perRoad.get(g.line)
    if (old === undefined || d < old) perRoad.set(g.line, d)
  }
  for (const [line, d] of perRoad) {
    out[0] = soft(out[0], d - line.half)
    out[1] = soft(out[1], d - line.outer)
    if (line.rank > 1) out[2] = soft(out[2], d - line.half)
  }
  return out
}
const two = [0, 0, 0]
export const curbAt = (x, z) => streetAt(x, z, two)[0]
export const walkAt = (x, z) => streetAt(x, z, two)[1]

// stretches where another road runs through: no markings, no median, no parking
const probe = {}
for (const r of roads) {
  let open = null
  for (let s = 0; s <= r.total; s += 1.5) {
    along(r, s, probe)
    let [near, rank] = [FAR, 0]
    for (const o of r.half > 6 ? [-0.8, 0, 0.8] : [0]) {
      const d = roadIndex.dist(probe.x - probe.tz * r.half * o, probe.z + probe.tx * r.half * o, false, r.id)
      if (d < near) {
        near = d
        rank = roadIndex.hit.rank
      }
    }
    if (near < 0.4) {
      if (open) {
        open[1] = s
        open[2] = Math.max(open[2], rank)
      } else r.gaps.push((open = [s, s, rank]))
    } else open = null
  }
}
// lanes no wider than a truck do not interrupt a large road
export const inGap = (r, s, pad = 0) => r.gaps.some(([a, b, rank]) => rank > 1 && s > a - pad && s < b + pad)
export const medianAt = (r, s) => r.median > 0 && s > 5 && s < r.total - 5 && !inGap(r, s, 7)

// stretches of every road on a bridge and on the tracks
const spans = (r, test) => {
  const out = []
  let open = null
  for (let s = 0; s <= r.total; s += 1.5) {
    along(r, s, probe)
    if (!test(probe.x, probe.z)) open = null
    else if (open) open[1] = s
    else out.push((open = [s, s]))
  }
  return out
}
const grade = rails.filter((r) => !r.up)
export const trackIndex = new Index(grade)
export const deckIndex = new Index(rails.filter((r) => r.up))
for (const r of roads) {
  r.over = spans(r, (x, z) => riverIndex.dist(x, z) < 0)
  r.cross = spans(r, (x, z) => trackIndex.dist(x, z) < 0)
}
// how far the player is from water they could fall into, negative on it
export const waterAt = (x, z) => {
  const d = riverIndex.dist(x, z)
  return d >= FAR ? d : Math.max(d, -roadIndex.dist(x, z, true))
}

const border = pairs(outline)
border.push(border[0])
export const wall = trace(border, { id: 0, half: 0, outer: 0 })
export const wallIndex = new Index([wall])
const insidePoly = (pts, x, z) => {
  let odd = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = [pts[i], pts[j]]
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd
  }
  return odd
}
// 0 outside, 1 on the border, 2 inside
const zoneOf = new Uint8Array(N)
for (let i = 0; i < N; i++) {
  const [x, z] = [((i % WORLD) + 0.5) * CHUNK_M, (((i / WORLD) | 0) + 0.5) * CHUNK_M]
  zoneOf[i] = wallIndex.cells[i] ? 1 : insidePoly(border, x, z) ? 2 : 0
}
export const chunkKind = (cx, cz) => (cx < 0 || cz < 0 || cx >= WORLD || cz >= WORLD ? 0 : zoneOf[cz * WORLD + cx])
export function inCity(x, z) {
  const kind = chunkKind(toChunk(x), toChunk(z))
  return kind === 1 ? insidePoly(border, x, z) : kind === 2
}

export const parks = greens.map(([name, kind, pts]) => {
  const p = pairs(pts)
  const [xs, zs] = [p.map((q) => q[0]), p.map((q) => q[1])]
  return { name, kind, pts: p, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
})
export function parkAt(x, z) {
  for (const p of parks) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && insidePoly(p.pts, x, z)) return p
  return null
}

export const labels = zoneData.map(([name, px, py, kind, mood]) => {
  const [x, z] = toWorld(px, py)
  return { name, x, z, kind, mood }
})
export function zoneAt(x, z) {
  let best = labels[0]
  let least = Infinity
  for (const l of labels) {
    const d = (l.x - x) ** 2 + (l.z - z) ** 2
    if (d < least) {
      least = d
      best = l
    }
  }
  return best
}
const chunkZone = new Array(N)
export const zoneOfChunk = (cx, cz) => (chunkZone[cz * WORLD + cx] ??= zoneAt((cx + 0.5) * CHUNK_M, (cz + 0.5) * CHUNK_M))

// a turned rectangle: x runs along the street, the front looks towards +z before turning by yaw
export const place = (x, z, yaw, w, d, extra) => ({ x, z, yaw, c: Math.cos(yaw), s: Math.sin(yaw), w, d, ...extra })
export const local = (B, x, z) => [B.x + x * B.c + z * B.s, B.z - x * B.s + z * B.c]
export function clash(A, B, gap = 0) {
  const [dx, dz] = [B.x - A.x, B.z - A.z]
  const [aw, ad, bw, bd] = [A.w / 2 + gap, A.d / 2 + gap, B.w / 2, B.d / 2]
  if (dx * dx + dz * dz > (Math.hypot(aw, ad) + Math.hypot(bw, bd)) ** 2) return false
  const c = Math.abs(A.c * B.c + A.s * B.s)
  const s = Math.abs(A.s * B.c - A.c * B.s)
  if (Math.abs(dx * A.c - dz * A.s) > aw + bw * c + bd * s) return false
  if (Math.abs(dx * A.s + dz * A.c) > ad + bw * s + bd * c) return false
  if (Math.abs(dx * B.c - dz * B.s) > bw + aw * c + ad * s) return false
  return Math.abs(dx * B.s + dz * B.c) <= bd + aw * s + ad * c
}

const lots = new Array(N)
const owned = new Array(N)
export const eachChunk = (B, fn) => {
  const [ex, ez] = [(B.w * Math.abs(B.c) + B.d * Math.abs(B.s)) / 2 + 2, (B.w * Math.abs(B.s) + B.d * Math.abs(B.c)) / 2 + 2]
  for (let z = Math.max(0, toChunk(B.z - ez)); z <= Math.min(WORLD - 1, toChunk(B.z + ez)); z++) for (let x = Math.max(0, toChunk(B.x - ex)); x <= Math.min(WORLD - 1, toChunk(B.x + ex)); x++) fn(z * WORLD + x)
}
const put = (B) => {
  eachChunk(B, (i) => (lots[i] ??= []).push(B))
  const i = toChunk(B.z) * WORLD + toChunk(B.x)
  ;(owned[i] ??= []).push(B)
  return B
}

const camp = place((HOME_X + 0.5) * CHUNK_M, (HOME_Z + 0.5) * CHUNK_M, 0, CHUNK_M * 3 + 8, CHUNK_M * 3 + 8)

export const landmarks = places.map(([id, t, px, py, deg, w, d, name]) => {
  const [x, z] = toWorld(px, py)
  return put(place(x, z, (deg * Math.PI) / 180, w, d, { t, id, name, landmark: true, seed: hash(px, py), h: 0, room: 3 }))
})
export const stations = stationData.map(({ name, line, at, len }) => {
  const r = rails[line]
  const [x, z] = toWorld(...at)
  let best = 0
  let least = Infinity
  for (let s = 0; s < r.total; s += 2) {
    along(r, s, probe)
    const d = Math.hypot(probe.x - x, probe.z - z)
    if (d < least) [least, best] = [d, s]
  }
  along(r, best, probe)
  const yaw = Math.atan2(-probe.tz, probe.tx)
  return put(place(probe.x, probe.z, yaw, len, 17, { t: 'station', id: name, name, landmark: true, seed: line, h: 0, room: 1, rail: r, mid: best, up: r.up }))
})

// trains stand where the power went out
export const trains = []
for (const r of rails) {
  for (let s = 90; s < r.total - 90; s += 330) {
    const n = 3 + (hash(r.id, s) % 3)
    const cars = []
    for (let i = 0; i < n; i++) {
      along(r, s + i * 20.6, probe)
      const side = hash(r.id, s, 1) % 2 ? 1.9 : -1.9
      const [x, z] = [probe.x - probe.tz * side, probe.z + probe.tx * side]
      const B = place(x, z, Math.atan2(-probe.tz, probe.tx), 20, 2.9, { t: 'krl', seed: hash(r.id, s), end: i === 0 ? -1 : i === n - 1 ? 1 : 0, y: r.up ? DECK_Y + 0.35 : 0.25, h: 4, room: 0.5, up: r.up })
      if (r.up || (roadIndex.dist(x, z, true) > 13 && riverIndex.dist(x, z) > 11)) cars.push(B)
    }
    if (cars.length === n) for (const B of cars) trains.push(put(B))
  }
}
// bus stops in the middle of the large roads
export const haltes = []
for (const r of roads) {
  if (r.cls !== 'raya') continue
  for (let s = 130; s < r.total - 60; s += 20) {
    if (haltes.some((h) => h.road === r && Math.abs(h.mid - s) < 380)) continue
    if (![-15, -7, 0, 7, 15].every((o) => medianAt(r, s + o))) continue
    along(r, s, probe)
    if (tollIndex.dist(probe.x, probe.z) < 5 || deckIndex.dist(probe.x, probe.z) < 5 || riverIndex.dist(probe.x, probe.z) < 12) continue
    haltes.push(put(place(probe.x, probe.z, Math.atan2(-probe.tz, probe.tx), 20, 2.8, { t: 'halte', road: r, mid: s, seed: hash(r.id, s), h: 4.2, room: 0 })))
  }
}
// the quarantine wall in pieces short enough for one collider each
export const WALL_H = 6.5
const barrier = new Array(N)
for (let s = 0; s < wall.total - 0.5; s += 6) {
  const [a, b] = [along(wall, s), along(wall, Math.min(wall.total, s + 6))]
  const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2]
  const B = place(x, z, Math.atan2(-(b.z - a.z), b.x - a.x), Math.hypot(b.x - a.x, b.z - a.z) + 0.3, 0.5, { t: 'wall', h: WALL_H, gate: roadIndex.dist(x, z) < 0.5, own: toChunk(z) * WORLD + toChunk(x) })
  eachChunk(B, (i) => (barrier[i] ??= []).push(B))
}
// the camp is fenced off along whole cells, with three gates on every side
const [CX0, CX1, CZ0, CZ1] = [(HOME_X - 1) * CHUNK_M - 1.5, (HOME_X + 2) * CHUNK_M + 1.5, (HOME_Z - 1) * CHUNK_M - 1.5, (HOME_Z + 2) * CHUNK_M + 1.5]
export const campGates = []
for (const [x0, z0, x1, z1] of [[CX0, CZ0, CX1, CZ0], [CX0, CZ1, CX1, CZ1], [CX0, CZ0, CX0, CZ1], [CX1, CZ0, CX1, CZ1]]) {
  const flat = z0 === z1
  const [from, to] = flat ? [x0, x1] : [z0, z1]
  const lay = (a, b, extra) => {
    const mid = (a + b) / 2
    const B = place(flat ? mid : x0, flat ? z0 : mid, flat ? 0 : Math.PI / 2, b - a, 0.5, extra)
    B.own = toChunk(B.z) * WORLD + toChunk(B.x)
    eachChunk(B, (i) => (barrier[i] ??= []).push(B))
    return B
  }
  let last = from
  for (let i = 0; i < 3; i++) {
    const gate = from + 1.5 + i * CHUNK_M + 15
    lay(last, gate, { t: 'camp', h: 3.2 })
    campGates.push(lay(gate, gate + 9, { t: 'campgate', h: 0 }))
    last = gate + 9
  }
  lay(last, to, { t: 'camp', h: 3.2 })
}

// does a footprint keep clear of streets, water, tracks, the wall and everything built before
function fits(B, gap, room) {
  const list = lots[toChunk(B.z) * WORLD + toChunk(B.x)]
  if (list) for (const o of list) if (clash(B, o, Math.max(gap, o.room ?? 0))) return false
  let ok = true
  eachChunk(B, (i) => {
    if (!ok || !lots[i] || lots[i] === list) return
    for (const o of lots[i]) if (clash(B, o, Math.max(gap, o.room ?? 0))) return (ok = false)
  })
  if (!ok || clash(B, camp)) return false
  const [nw, nd] = [Math.max(1, Math.ceil(B.w / 6)), Math.max(1, Math.ceil(B.d / 6))]
  for (let j = 0; j <= nd; j++) {
    for (let i = 0; i <= nw; i++) {
      if (nw > 2 && nd > 2 && i > 0 && j > 0 && i < nw && j < nd && (i + j) % 2) continue
      const [x, z] = local(B, (i / nw - 0.5) * B.w, (j / nd - 0.5) * B.d)
      if (roadIndex.dist(x, z, true) < room) return false
      if (riverIndex.dist(x, z) < 2.6) return false
      if (railIndex.dist(x, z) < 2) return false
      if (tollIndex.dist(x, z) < 2) return false
      if (!inCity(x, z) || wallIndex.dist(x, z) < 4) return false
      if (parkAt(x, z)) return false
    }
  }
  return true
}

// what stands along a street: kind, width, depth, storeys, setback, gap to the neighbour
const FRONTS = {
  cbd: { raya: { tower: 9, slab: 4, ruko: 2, lot: 1.4 }, jalan: { slab: 4, ruko: 4, tower: 1, house: 2, lot: 1 }, gang: { shack: 7, house: 3, ruko: 1 } },
  city: { raya: { slab: 5, ruko: 6, tower: 1, lot: 1 }, jalan: { ruko: 6, slab: 2, house: 3, lot: 1 }, gang: { shack: 6, house: 5, ruko: 1 } },
  ruko: { raya: { ruko: 10, slab: 3, depot: 1, lot: 1.8 }, jalan: { ruko: 9, house: 3, slab: 1, depot: 1, lot: 1.8 }, gang: { ruko: 2, shack: 6, house: 4 } },
  market: { raya: { ruko: 10, slab: 2, depot: 2, lot: 1 }, jalan: { ruko: 10, depot: 2, stall: 2, lot: 1.8 }, gang: { ruko: 3, shack: 6, depot: 1 } },
  kampung: { raya: { ruko: 10, slab: 2, depot: 1, lot: 1.8 }, jalan: { ruko: 6, house: 6, shack: 2, depot: 1, mosque: 0.5, lot: 1 }, gang: { shack: 9, house: 4, ruko: 0.6, mosque: 0.3, lot: 1 } },
  house: { raya: { ruko: 8, slab: 3, gov: 1, lot: 1 }, jalan: { house: 9, ruko: 4, gov: 1, mosque: 0.4, lot: 1 }, gang: { house: 9, shack: 3, lot: 0.5 } },
  villa: { raya: { slab: 5, villa: 3, ruko: 3 }, jalan: { villa: 10, house: 2, slab: 1, ruko: 1.4, gov: 0.6, mosque: 0.2 }, gang: { house: 7, villa: 2, shack: 1 } },
  gov: { raya: { gov: 5, slab: 5, tower: 1 }, jalan: { gov: 6, slab: 3, house: 2, ruko: 2 }, gang: { house: 5, gov: 2 } },
  park: { raya: { gov: 3, slab: 2, lot: 1 }, jalan: { gov: 3, lot: 1, house: 1 }, gang: { lot: 1 } },
}
const PLANS = {
  tower: (r, cls, mood) => {
    const w = r.pick([24, 27, 30, 33])
    const floors = r.int(16, mood === 'cbd' ? 44 : 26)
    return { w, d: r.pick([24, 27, 30]), floors, set: 8 + r.next() * 4, gap: 7 }
  },
  slab: (r, cls) => ({ w: r.pick([15, 18, 21, 24, 30]), d: r.pick([12, 15, 18]), floors: r.int(4, cls === 'raya' ? 13 : 8), set: cls === 'raya' ? 5 + r.next() * 3 : 3, gap: 3 }),
  ruko: (r, cls) => {
    const n = r.int(2, cls === 'raya' ? 6 : 4)
    return { n, w: n * 4.5, d: r.pick([12, 13.5, 15]), floors: r.int(2, cls === 'raya' ? 5 : 3), set: cls === 'raya' ? 2.6 : cls === 'jalan' ? 1.4 : 0.5, gap: r.chance(0.6) ? 0.06 : 1.6 }
  },
  house: (r) => ({ w: r.range(7.5, 11), d: r.range(8.5, 12), floors: r.chance(0.45) ? 2 : 1, set: 2.6, gap: r.range(0.6, 1.8), yard: 2.2 }),
  shack: (r) => ({ w: r.range(4.4, 7), d: r.range(5.5, 8.5), floors: r.chance(0.4) ? 2 : 1, set: 0.35, gap: r.chance(0.6) ? 0.15 : 1.3 }),
  villa: (r) => ({ w: r.range(13, 17), d: r.range(11, 15), floors: r.chance(0.5) ? 2 : 1, set: 7, gap: 5, yard: 6 }),
  gov: (r) => ({ w: r.pick([21, 24, 30]), d: r.pick([13, 15]), floors: r.int(2, 5), set: 7, gap: 6 }),
  depot: (r) => ({ w: r.pick([12, 15, 18]), d: r.pick([18, 21, 24]), floors: 2, set: 3, gap: 2 }),
  stall: (r) => ({ w: r.pick([18, 24]), d: 12, floors: 1, set: 1.5, gap: 2 }),
  mosque: () => ({ w: 13, d: 13, floors: 1, set: 3, gap: 3 }),
  lot: (r) => ({ w: r.pick([12, 15, 18]), d: r.pick([12, 15]), floors: 0, set: 0.6, gap: 1 }),
}
const REAR = { cbd: { slab: 2, house: 3, shack: 3, lot: 1 }, city: { house: 4, shack: 6, slab: 1, lot: 0.6 }, ruko: { shack: 7, house: 4, depot: 0.6 }, market: { shack: 7, depot: 1, house: 2 }, kampung: { shack: 9, house: 3, mosque: 0.15 }, house: { house: 7, shack: 3 }, villa: { villa: 2, house: 6 }, gov: { gov: 2, house: 2, slab: 1 }, park: { house: 1 } }

const height = (t, floors) => (t === 'shack' ? 2.9 + (floors - 1) * 2.6 : t === 'house' || t === 'villa' ? 3.3 * floors : t === 'depot' ? 7.5 : t === 'stall' ? 4 : t === 'mosque' ? 6 : t === 'lot' ? 0 : GROUND_FLOOR + STOREY * (floors - 1))
// some shops can be entered, every other one of those hides behind a locked steel door
const opened = (t, p, seed) => (t === 'ruko' && p.n > 1 && seed % 7 < 2 ? 1 + (seed % 2) : 0)
const raise = (t, x, z, yaw, p, seed, mood) => place(x, z, yaw, p.w, p.d, { t, floors: p.floors, n: p.n, yard: p.yard ?? 0, h: height(t, p.floors), seed, mood, shop: opened(t, p, seed) })

const tries = (r, side, s, mood, seed) => {
  const rng = createRng(seed)
  const cls = r.cls === 'raya' || r.cls === 'ring' ? 'raya' : r.cls === 'gang' ? 'gang' : 'jalan'
  const menu = FRONTS[mood][cls]
  for (let k = 0; k < 4; k++) {
    // whatever is too large gives way to something smaller
    const t = k === 0 ? rng.weighted(menu) : k === 1 ? (cls === 'gang' ? 'shack' : 'ruko') : mood === 'villa' || mood === 'gov' || mood === 'park' ? 'house' : 'shack'
    const p = PLANS[t](rng, cls, mood)
    if (k === 1 && p.n) [p.n, p.w] = [2, 9]
    const mid = s + p.w / 2
    if (mid + p.w / 2 > r.total) continue
    along(r, mid, probe)
    const [nx, nz] = [-probe.tz * side, probe.tx * side]
    const o = r.outer + p.set + p.d / 2
    const B = raise(t, probe.x + nx * o, probe.z + nz * o, Math.atan2(-nx, -nz), p, rng.int(1, 1e9), mood)
    if (!fits(B, Math.min(p.gap, 0.05), Math.min(p.set, 1.2) * 0.6)) continue
    put(B)
    return { B, step: p.w + p.gap }
  }
  return null
}

const fronts = []
for (const rank of [3, 2, 1]) {
  for (const r of roads) {
    if (r.rank !== rank || r.cls === 'ramp') continue
    for (const side of [1, -1]) {
      let s = 0.5
      let i = 0
      while (s < r.total - 4) {
        along(r, Math.min(r.total, s + 6), probe)
        const { mood } = zoneAt(probe.x - probe.tz * side * 20, probe.z + probe.tx * side * 20)
        const done = tries(r, side, s, mood, hash(r.id, side, i++, 7))
        if (done) fronts.push(done.B)
        s += done ? done.step : 3
      }
    }
  }
}
// rows behind the street front, one lane further each time
for (let row = 0, last = fronts; row < 5 && last.length; row++) {
  const next = []
  for (const F of last) {
    if (F.t === 'tower' || F.t === 'lot') continue
    const rng = createRng(hash(F.seed, row, 3))
    const span = F.w
    for (let o = -span / 2; o < span / 2 - 2; ) {
      const t = rng.weighted(REAR[F.mood])
      const p = PLANS[t](rng, 'gang', F.mood)
      const lane = rng.chance(0.3) ? 0.6 : 2.7
      const [x, z] = local(F, o + p.w / 2, -F.d / 2 - lane - (p.yard ?? 0) - p.d / 2)
      const B = raise(t, x, z, F.yaw, p, rng.int(1, 1e9), F.mood)
      if (fits(B, 0.1, 0.8)) next.push(put(B))
      o += p.w + Math.min(1.6, p.gap)
    }
  }
  last = next
}

// what is left inside a chunk: single houses, then trees. nothing here crosses the chunk border
const infill = new Map()
export function fillOf(cx, cz) {
  const id = cz * WORLD + cx
  if (infill.has(id)) return infill.get(id)
  const out = { houses: [], trees: [] }
  infill.set(id, out)
  if (!chunkKind(cx, cz) || isHome(cx, cz)) return out
  const rng = createRng(hash(cx, cz, 91))
  const [x0, z0] = [cx * CHUNK_M, cz * CHUNK_M]
  const { mood } = zoneOfChunk(cx, cz)
  const free = (B, gap, room) => !out.houses.some((o) => clash(B, o, gap)) && fits(B, gap, room)
  if (mood !== 'park' && mood !== 'gov') {
    for (let k = 0; k < 16; k++) {
      const [x, z] = [x0 + rng.range(5, 31), z0 + rng.range(5, 31)]
      const wide = roadIndex.dist(x, z, true)
      const near = roadIndex.hit
      const yaw = (near ? Math.atan2(along(near, roadIndex.s, probe).tx, probe.tz) : (lots[id]?.[0]?.yaw ?? 0)) + rng.int(0, 3) * (Math.PI / 2)
      if (wide < 4) continue
      const p = PLANS[mood === 'villa' && k < 5 ? 'villa' : rng.chance(0.3) ? 'house' : 'shack'](rng)
      const B = raise(p.yard === 6 ? 'villa' : p.yard ? 'house' : 'shack', x, z, yaw, p, rng.int(1, 1e9), mood)
      B.yard = 0
      const [ex, ez] = [(B.w * Math.abs(B.c) + B.d * Math.abs(B.s)) / 2 + 0.3, (B.w * Math.abs(B.s) + B.d * Math.abs(B.c)) / 2 + 0.3]
      if (x - ex < x0 || x + ex > x0 + CHUNK_M || z - ez < z0 || z + ez > z0 + CHUNK_M) continue
      if (free(B, 1.3, 1)) out.houses.push(B)
    }
  }
  const many = { park: 16, gov: 12, villa: 14, cbd: 7, house: 8 }[mood] ?? 5
  for (let k = 0; k < many; k++) {
    const [x, z] = [x0 + rng.range(1.8, 34.2), z0 + rng.range(1.8, 34.2)]
    const park = parkAt(x, z)
    if (!park && !rng.chance(0.7)) continue
    if (roadIndex.dist(x, z, true) < 1.6 || riverIndex.dist(x, z) < 1.6 || railIndex.dist(x, z) < 2.6 || tollIndex.dist(x, z) < 3 || !inCity(x, z) || wallIndex.dist(x, z) < 3) continue
    if (park && park.kind === 'monas' && onPath(x, z) < 2.4) continue
    const T = place(x, z, 0, 2.4, 2.4)
    if (clash(T, camp) || out.houses.some((o) => clash(T, o)) || (lots[id] ?? []).some((o) => clash(T, o, o.room ?? 0)) || out.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 4.4)) continue
    out.trees.push({ x, z, s: rng.int(1, 65535), palm: rng.chance(mood === 'kampung' || mood === 'park' ? 0.3 : 0.16) })
  }
  return out
}

// promenades of the monas park, as on the plan
export const paths = [
  [[492, 473, 530, 512], 4.5], [[562, 494, 550, 512], 4.5], [[530, 537, 494, 583], 4.5], [[550, 537, 592, 583], 4.5],
  [[530, 512, 550, 512, 550, 537, 530, 537, 530, 512], 5], [[540, 473, 540, 512], 7], [[540, 537, 540, 586], 7], [[493, 524, 530, 524], 7], [[550, 524, 580, 524], 7],
].map(([pts, half], id) => trace(pairs(pts), { id, half, outer: half }))
export const pathIndex = new Index(paths)
export const onPath = (x, z) => pathIndex.dist(x, z)

const none = []
export const lotsIn = (cx, cz) => lots[cz * WORLD + cx] ?? none
export const lotsOf = (cx, cz) => owned[cz * WORLD + cx] ?? none
export const wallIn = (cx, cz) => barrier[cz * WORLD + cx] ?? none

// the lines that run through a chunk with the part of them that is close
export function linesIn(index, cx, cz) {
  const out = new Map()
  for (const g of index.cells[cz * WORLD + cx] ?? none) {
    const old = out.get(g.line)
    if (old) {
      old[0] = Math.min(old[0], g.s)
      old[1] = Math.max(old[1], g.s + g.len)
    } else out.set(g.line, [g.s, g.s + g.len])
  }
  return out
}

// road pieces between two junctions, the places where barricades appear
const nodes = []
const nodeAt = (x, z) => {
  for (const n of nodes) if (Math.hypot(n.x - x, n.z - z) < 26) return n.id
  nodes.push({ id: nodes.length, x, z })
  return nodes.length - 1
}
export const pieces = []
for (const rank of [3, 2, 1]) {
  for (const r of roads) {
    if (r.rank !== rank) continue
    const stops = r.gaps.map(([a, b]) => [a, b])
    if (!r.closed && (!stops.length || stops[0][0] > 3)) stops.unshift([0, 0])
    if (!r.closed && stops[stops.length - 1][1] < r.total - 3) stops.push([r.total, r.total])
    for (let i = 0; i < stops.length; i++) {
      const [a, b] = [stops[i], stops[i + 1] ?? (r.closed ? [stops[0][0] + r.total, 0] : null)]
      if (!b) break
      const from = along(r, (a[0] + a[1]) / 2)
      const to = along(r, Math.min(r.total, i + 1 < stops.length ? (b[0] + b[1]) / 2 : (stops[0][0] + stops[0][1]) / 2))
      pieces.push({ id: pieces.length, road: r, a: nodeAt(from.x, from.z), b: nodeAt(to.x, to.z), s0: a[1], s1: b[0], s: (a[1] + b[0]) / 2 })
    }
  }
}
export const nodeCount = nodes.length
