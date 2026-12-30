import { createRng, hash } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { FACADE, GeoBuilder, LIGHT_RANGE, SIDE, TEX, style } from '../procedural/GeoBuilder.js'
import { drawLot, farLot, has } from './buildings.js'
import { DECK_HALF, DECK_Y, TOLL_Y, along, chunkKind, deckIndex, fillOf, inGap, lotsOf, medianAt, railIndex, rails, riverIndex, roadIndex, roads, toll, tollIndex, wall, wallIn, wallIndex, zoneOfChunk } from './city.js'
import { away } from './collision.js'
import { drawGround, scraps } from './ground.js'
import { CHUNK_M, CURB, WORLD, WORLD_M, toChunk } from './grid.js'
import { drawLandmark, isLandmark } from './landmarks.js'
import { FINE } from './layout.js'
import { drawBlock, drawProp, drawWall } from './props.js'

const IRON = style(TEX.PIPE, [0.2, 0.2, 0.21], 0, 0.5, 1)
const POLE = style(TEX.PIPE, [0.46, 0.5, 0.48], 0, 0.5, 1)
const F = CHUNK_M / FINE
export const CITY_LAYER = 200
export const TILE = 3
export const TILES = WORLD / TILE

function lampBody(b, l) {
  if (l.kind === 'none') return
  const glow = style(TEX.PLATE, l.c, 5)
  if (l.kind === 'ceiling') return b.box(l.x - 0.7, l.y - 0.03, l.z - 0.08, l.x + 0.7, l.y + 0.06, l.z + 0.08, glow, Infinity, true)
  b.at(l.x, 0, l.z, { ry: l.yaw ?? 0 }, () => {
    if (l.kind === 'twin') {
      b.cyl(0, 0, 0, 0.17, 0.9, POLE, { sides: 8 })
      b.cyl(0, 0.9, 0, 0.12, l.y + 0.4, POLE, { sides: 7, r1: 0.07 })
      for (const k of [-1, 1]) {
        b.rod([0, l.y + 0.3, 0], [0, l.y + 0.75, k * 1.8], 0.045, POLE, 5)
        b.box(-0.14, l.y + 0.68, k * 2.1 - 0.4, 0.14, l.y + 0.82, k * 2.1 + 0.4, IRON, Infinity, true)
        b.box(-0.1, l.y + 0.66, k * 2.1 - 0.3, 0.1, l.y + 0.68, k * 2.1 + 0.3, glow, Infinity, true)
      }
      return
    }
    b.cyl(0, 0, 0, 0.13, 0.7, IRON, { sides: 8 })
    b.cyl(0, 0.7, 0, 0.08, l.y + (l.yaw === undefined ? -0.1 : 0.5), l.yaw === undefined ? IRON : POLE, { sides: 6, r1: 0.055 })
    if (l.yaw === undefined) return b.blob(0, l.y + 0.1, 0, 0.24, 0.24, { ...glow, e: 2.4 }, createRng(1), 0, 9, 6)
    b.rod([0, l.y + 0.45, 0], [0, l.y + 0.62, 1.1], 0.035, POLE, 5)
    b.box(-0.13, l.y + 0.54, 0.98, 0.13, l.y + 0.68, 1.62, IRON, Infinity, true)
  })
}

const SKY_DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2 + 0.2), Math.sin((i / 8) * Math.PI * 2 + 0.2)])
const SKY_STEPS = [1.4, 3.2, 6, 10, 16, 24]

function bake(b, L, lamps, rooms, height, cover) {
  const n = b.count
  const light = new Uint8Array(n * 4)
  const blotch = (x, z) => 0.93 + Math.sin(x * 0.61 + Math.sin(z * 0.37) * 2.1) * Math.sin(z * 0.53 + Math.sin(x * 0.29) * 1.7) * 0.1
  const [wx, wz] = [L.cx * CHUNK_M, L.cz * CHUNK_M]
  let [lx, ly, lz, lnx, lnz, lny, seen, near] = [NaN, 0, 0, 0, 0, 0, 1, []]
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]]
    const [nx, ny, nz] = [b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2]]
    let ao = 1
    if (y < 0.1 && ny > 0.9) {
      for (const [dx, dz] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) if (height(x + dx, z + dz) > 0.8) ao *= 0.84
    } else if (y < 3) ao = 0.7 + 0.3 * Math.min(1, Math.max(0, y) / 2.2)
    b.col[i * 4 + 3] = ao
    if (b.mat[i * 4] < FACADE && ny > 0.9 && y < 0.2) for (let k = 0; k < 3; k++) b.col[i * 4 + k] *= blotch(x + wx, z + wz)

    const out = Math.abs(ny) < 0.5 ? 1.1 : 0.3
    const [ox, oy, oz] = [x + nx * out, y + ny * 0.3 + 0.05, z + nz * out]
    let room = null
    if (rooms.length && y < 3.95) for (const r of rooms) if (away(r, x + nx * 0.25 + wx, z + nz * 0.25 + wz) === 0) room = r

    // share of open sky above the point, small props reuse the answer of their neighbour
    if (Math.abs(x - lx) + Math.abs(y - ly) + Math.abs(z - lz) > 0.5 || nx * lnx + ny * lny + nz * lnz < 0.7) {
      let [open, total] = [0, 0]
      if (!room) {
        for (const [dx, dz] of SKY_DIRS) {
          const face = dx * nx + dz * nz
          if (face < -0.3) continue
          const weight = ny > 0.5 ? 1 : 0.25 + Math.max(0, face)
          let tan = 0
          for (const s of SKY_STEPS) {
            const top = height(ox + dx * s, oz + dz * s) - oy
            if (top > tan * s) tan = top / s
          }
          open += weight * (1 - tan / Math.hypot(1, tan))
          total += weight
        }
      }
      seen = room ? 0.05 : total ? 0.16 + 0.84 * (open / total) : 0.3
      if (!room && y < DECK_Y - 1.6 && cover(ox, oz) === 2) seen *= 0.45
      ;[lx, ly, lz, lnx, lny, lnz] = [x, y, z, nx, ny, nz]
      near = lamps.filter((l) => l.room === room && (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2 < (l.r + 1.7) ** 2)
    }

    let [r, g, bl] = [0, 0, 0]
    for (const l of near) {
      const [dx, dy, dz] = [l.x - ox, l.y - oy, l.z - oz]
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > l.r * l.r) continue
      const d = Math.sqrt(d2)
      if (!room) {
        let blocked = false
        const steps = Math.floor(d / 1.5)
        for (let k = 1; k < steps && !blocked; k++) blocked = height(ox + (dx * k) / steps, oz + (dz * k) / steps) > oy + (dy * k) / steps + 0.1
        if (blocked) continue
      }
      const f = 1 - d2 / (l.r * l.r)
      const a = f * f * (0.3 + 0.7 * Math.max(0, (nx * dx + ny * dy + nz * dz) / (d + 0.01))) * 1.7
      r += l.c[0] * a
      g += l.c[1] * a
      bl += l.c[2] * a
    }
    // square root keeps precision in the dark end
    light[i * 4] = Math.min(255, Math.sqrt(r / LIGHT_RANGE) * 255)
    light[i * 4 + 1] = Math.min(255, Math.sqrt(g / LIGHT_RANGE) * 255)
    light[i * 4 + 2] = Math.min(255, Math.sqrt(bl / LIGHT_RANGE) * 255)
    light[i * 4 + 3] = Math.round(seen * 255)
  }
  return light
}

// camera-facing sprites: kind 0 = halo, 1 = vertical shaft, 2 = halo that never switches off
class Glows {
  constructor() {
    this.pos = []
    this.off = []
    this.uv = []
    this.col = []
    this.idx = []
  }

  quad(x, y, z, l, kind, corners, k) {
    const base = this.pos.length / 3
    for (const [ox, oy, u, v] of corners) {
      this.pos.push(x, y, z)
      this.off.push(ox, oy)
      this.uv.push(u, v)
      this.col.push(l.c[0] * k, l.c[1] * k, l.c[2] * k, kind * 10 + l.s * 0.999)
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  lamp(l, ox, oz, far = false) {
    if (l.kind === 'none') return
    const arms = l.kind === 'twin' ? [-2.1, 2.1] : l.kind === 'pole' && l.yaw !== undefined ? [1.3] : [0]
    for (const arm of far ? arms.slice(0, 1) : arms) {
      const [x, z] = [l.x + ox + Math.sin(l.yaw ?? 0) * arm, l.z + oz + Math.cos(l.yaw ?? 0) * arm]
      const y = l.y + (l.kind === 'ceiling' ? 0 : l.yaw === undefined ? 0.1 : 0.55)
      this.quad(x, y, z, l, l.kind === 'ceiling' ? 2 : 0, [[-1.6, -1.6, -1, -1], [1.6, -1.6, 1, -1], [1.6, 1.6, 1, 1], [-1.6, 1.6, -1, 1]], l.kind === 'ceiling' ? 0.5 : 1.7)
      if (far || l.kind === 'ceiling') continue
      this.quad(x, y, z, l, 1, [[-y * 0.75, -y, -1, 0], [y * 0.75, -y, 1, 0], [0.35, 0, 1, 1], [-0.35, 0, -1, 1]], 0.1)
    }
  }

  pack() {
    return { pos: new Float32Array(this.pos), off: new Float32Array(this.off), uv: new Float32Array(this.uv), col: new Float32Array(this.col), idx: this.pos.length > 190000 ? new Uint32Array(this.idx) : new Uint16Array(this.idx) }
  }
}

export function buildChunk(getLayout, region, cx, cz, simple = 0) {
  const L = getLayout(cx, cz)
  const b = new GeoBuilder(simple)
  const [wx, wz] = [cx * CHUNK_M, cz * CHUNK_M]
  const id = cz * WORLD + cx
  drawGround(b, L, simple)
  scraps(b, L, simple)
  for (const B of lotsOf(cx, cz)) isLandmark(B.t) ? drawLandmark(b, B, wx, wz, simple) : drawLot(b, B, wx, wz, L.district, simple)
  for (const B of fillOf(cx, cz).houses) drawLot(b, B, wx, wz, L.district, simple)
  for (const B of region.blocksIn(cx, cz)) if (B.own === id) drawBlock(b, B, wx, wz)
  for (const B of wallIn(cx, cz)) if (B.own === id) drawWall(b, B, wx, wz, simple)
  for (const p of L.props) drawProp(b, L, p, simple)
  for (const h of L.hazards) {
    if (h.t !== 'steam') continue
    b.cyl(h.x, 0, h.z, 0.75, 0.05, style(TEX.HAZARD, [0.8, 0.8, 0.8]), { sides: 12 })
    b.cyl(h.x, 0.05, h.z, 0.55, 0.07, style(TEX.GRATE, [0.5, 0.4, 0.35], 0, 0.5, 0.8), { sides: 12 })
  }
  for (const l of L.lamps) lampBody(b, l)

  const near = []
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) near.push(getLayout(cx + dx, cz + dz))
  // light raster of this chunk and its neighbours in one piece
  const W = FINE * 3
  const tall = new Float32Array(W * W)
  const lids = new Uint8Array(W * W)
  const rooms = []
  const lamps = []
  near.forEach((M, k) => {
    if (!M) return
    const [ox, oz] = [k % 3, Math.floor(k / 3)]
    for (let j = 0; j < FINE; j++) {
      const at = (oz * FINE + j) * W + ox * FINE
      tall.set(M.vis.subarray(j * FINE, (j + 1) * FINE), at)
      lids.set(M.cover.subarray(j * FINE, (j + 1) * FINE), at)
    }
    rooms.push(...M.rooms)
    for (const l of M.lamps) {
      const [x, z] = [l.x + (ox - 1) * CHUNK_M, l.z + (oz - 1) * CHUNK_M]
      if (x < -l.r || z < -l.r || x > CHUNK_M + l.r || z > CHUNK_M + l.r) continue
      lamps.push({ ...l, x, z, room: l.kind === 'ceiling' ? M.rooms.find((r) => away(r, x + wx, z + wz) === 0) ?? null : null })
    }
  })
  const cell = (x, z) => {
    const [i, j] = [Math.floor(x / F) + FINE, Math.floor(z / F) + FINE]
    return i < 0 || j < 0 || i >= W || j >= W ? -1 : j * W + i
  }
  const light = bake(b, L, lamps, rooms, (x, z) => tall[cell(x, z)] ?? 0, (x, z) => lids[cell(x, z)] ?? 0)
  const glows = new Glows()
  for (const l of L.lamps) glows.lamp(l, 0, 0)
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (let i = 0; i < b.pos.length; i++) {
    box[i % 3] = Math.min(box[i % 3], b.pos[i])
    box[3 + (i % 3)] = Math.max(box[3 + (i % 3)], b.pos[i])
  }
  const cuts = b.sorted()
  return { solid: b.pack(light), glow: glows.pack(), box, cuts }
}

const LEAF = [[0.62, 0.8, 0.5], [0.5, 0.7, 0.42], [0.72, 0.84, 0.5]]
function farTree(b, x, z, s, palm) {
  const [h, r] = palm ? [7.4, 1.7] : [4.2 + (s % 9) * 0.1, 2.1 + (s % 7) * 0.13]
  const leaf = style(TEX.LEAF, LEAF[s % 3], 0, 0.2, 2.4)
  const [lo, hi] = [h - r * (palm ? 0.35 : 0.8), h + r * (palm ? 0.3 : 0.75)]
  const base = b.count
  const ring = palm ? 5 : 6
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * 6.283 + s
    b.vert(x + Math.cos(a) * r, h, z + Math.sin(a) * r, Math.cos(a) * 0.9, 0.4, Math.sin(a) * 0.9, i / 2, 0.5, leaf)
  }
  b.vert(x, hi, z, 0, 1, 0, 1, 1, leaf)
  b.vert(x, lo, z, 0, -1, 0, 1, 0, leaf)
  for (let i = 0; i < ring; i++) {
    const [p, q] = [base + i, base + ((i + 1) % ring)]
    b.idx.push(q, p, base + ring, p, q, base + ring + 1)
  }
}

// everything that lines the streets, sorted by chunk
function rows() {
  const trees = new Map()
  const lamps = new Map()
  const p = {}
  const drop = (map, x, z, item) => {
    const id = toChunk(z) * WORLD + toChunk(x)
    map.has(id) ? map.get(id).push(item) : map.set(id, [item])
  }
  const dry = (x, z) => riverIndex.dist(x, z) > 1.4 && railIndex.dist(x, z) > 1.4
  for (const r of roads) {
    if (r.cls === 'ramp') continue
    const raya = r.cls === 'raya'
    for (let k = 0; raya && 4 + k * 16 < r.total; k++) {
      along(r, 4 + k * 16, p)
      if (k % 2 && medianAt(r, 4 + k * 16) && dry(p.x, p.z) && tollIndex.dist(p.x, p.z) > 2 && deckIndex.dist(p.x, p.z) > 2) drop(trees, p.x, p.z, [p.x, p.z, k, 1])
    }
    for (let k = 0; r.rank > 1 && 5.5 + k * 11 < r.total; k++) {
      const s = 5.5 + k * 11
      if (inGap(r, s, 4)) continue
      along(r, s, p)
      for (const side of [-1, 1]) {
        const o = side * (r.half + 0.75)
        const [x, z] = [p.x - p.tz * o, p.z + p.tx * o]
        const leafy = { villa: 0.85, gov: 0.8, park: 0.8, cbd: 0.6 }[zoneOfChunk(toChunk(x), toChunk(z)).mood] ?? 0.3
        if (!createRng(hash(r.id, k, side, 21)).chance(raya ? 0.72 : leafy) || !dry(x, z) || roadIndex.dist(x, z) < 0.15 || deckIndex.dist(x, z) < 2 || tollIndex.dist(x, z) < 2) continue
        drop(trees, x, z, [x, z, hash(r.id, k, side) % 1000, 0])
      }
    }
    const [step, from] = raya ? [32, 12] : [27, 9]
    for (let s = from; s < r.total; s += step) {
      if (raya ? !medianAt(r, s) : inGap(r, s, 3)) continue
      along(r, s, p)
      const o = raya ? 0 : (r.id % 2 ? 1 : -1) * (r.half + (r.rank === 1 ? 0.45 : 0.5))
      const [x, z] = [p.x - p.tz * o, p.z + p.tx * o]
      if (dry(x, z)) drop(lamps, x, z, { x, z, y: raya ? 8.4 : r.rank === 1 ? 4.6 : 6.2, s: (hash(r.id, s) % 100) / 100 })
    }
  }
  return { trees, lamps }
}

const concat = (parts, Type) => {
  const out = new Type(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

// the whole city as plain boxes, for everything beyond the loaded streets. tile after tile, so that
// neighbours lie next to each other in the index
export function buildFar() {
  const glows = new Glows()
  const parts = { pos: [], nor: [], uv: [], col: [], mat: [], idx: [] }
  const starts = [new Uint32Array(WORLD * WORLD + 1), new Uint32Array(WORLD * WORLD + 1)]
  const boxes = new Float32Array(WORLD * WORLD * 5)
  const { trees, lamps } = rows()
  const map = { ...style(CITY_LAYER, [1, 1, 1], 0, 0.2, WORLD_M) }
  let [verts, total, seq] = [0, 0, 0]
  for (let t = 0; t < TILES * TILES; t++) {
    const b = new GeoBuilder(true)
    for (let k = 0; k < TILE * TILE; k++, seq++) {
      const [cx, cz] = [(t % TILES) * TILE + (k % TILE), Math.floor(t / TILES) * TILE + Math.floor(k / TILE)]
      const id = cz * WORLD + cx
      const [x, z] = [cx * CHUNK_M, cz * CHUNK_M]
      starts[0][seq] = total + b.idx.length
      starts[1][seq] = glows.idx.length
      const from = b.count
      b.poly([[x, -CURB, z + CHUNK_M], [x + CHUNK_M, -CURB, z + CHUNK_M], [x + CHUNK_M, -CURB, z], [x, -CURB, z]], map)
      if (chunkKind(cx, cz)) {
        for (const B of lotsOf(cx, cz)) isLandmark(B.t) ? drawLandmark(b, B, 0, 0, 3) : has(B.t) && farLot(b, B)
        const { houses, trees: green } = fillOf(cx, cz)
        for (const B of houses) farLot(b, B)
        for (const g of green) farTree(b, g.x, g.z, g.s, g.palm)
        for (const g of trees.get(id) ?? []) farTree(b, ...g)
        const c = DISTRICTS[zoneOfChunk(cx, cz).kind].lamps[0]
        for (const l of lamps.get(id) ?? []) glows.lamp({ ...l, c, kind: 'pole' }, 0, 0, true)
      } else outside(b, cx, cz, x, z)
      const box = [x, z, x + CHUNK_M, z + CHUNK_M, 9]
      for (let i = from; i < b.count; i++) {
        const [px, py, pz] = [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]]
        box[0] = Math.min(box[0], px)
        box[1] = Math.min(box[1], pz)
        box[2] = Math.max(box[2], px)
        box[3] = Math.max(box[3], pz)
        box[4] = Math.max(box[4], py)
      }
      boxes.set(box, seq * 5)
    }
    const packed = b.pack()
    for (const key of ['pos', 'nor', 'uv', 'col', 'mat']) parts[key].push(packed[key])
    parts.idx.push(Uint32Array.from(b.idx, (i) => i + verts))
    verts += b.count
    total += b.idx.length
  }
  starts[0][seq] = total
  starts[1][seq] = glows.idx.length
  const lines = longThings()
  const solid = { pos: concat(parts.pos, Float32Array), nor: concat(parts.nor, Int8Array), uv: concat(parts.uv, Float32Array), col: concat(parts.col, Uint8Array), mat: concat(parts.mat, Uint8Array), idx: concat(parts.idx, Uint32Array) }
  return { solid, lines, glow: glows.pack(), starts, boxes }
}

// viaducts and the quarantine wall run through many chunks, they are drawn as their own small mesh
function longThings() {
  const b = new GeoBuilder(true)
  const [p, q] = [{}, {}]
  const grey = style(TEX.CONCRETE, [0.8, 0.79, 0.76], 0, 0.3, 3)
  const strip = (line, step, half, y0, y1, top) => {
    for (let s = 0; s < line.total - 0.1; s += step) {
      along(line, s, p)
      along(line, Math.min(line.total, s + step), q)
      const at = (e, o, y) => [e.x - e.tz * o, y, e.z + e.tx * o]
      for (const o of [-half, half]) b.poly([at(p, o, y0), at(q, o, y0), at(q, o, y1), at(p, o, y1)], grey, [-p.tz * Math.sign(o), 0, p.tx * Math.sign(o)])
      b.poly([at(p, -half, y1 - 0.8), at(q, -half, y1 - 0.8), at(q, half, y1 - 0.8), at(p, half, y1 - 0.8)], top, [0, 1, 0])
    }
  }
  for (const r of rails) if (r.up) strip(r, 12, DECK_HALF - 0.12, DECK_Y - 1.35, DECK_Y + 0.8, style(TEX.BALLAST, [1, 1, 1], 0, 0.2, 3))
  strip(toll, 12, toll.half - 0.12, TOLL_Y - 1.35, TOLL_Y + 0.85, style(TEX.ASPHALT, [1, 1, 1], 0, 0.4, 6))
  for (let s = 0; s < wall.total - 0.1; s += 6) {
    along(wall, s, p)
    along(wall, Math.min(wall.total, s + 6), q)
    for (const k of [-1, 1]) b.poly([[p.x, 0, p.z], [q.x, 0, q.z], [q.x, 6.3, q.z], [p.x, 6.3, p.z]], grey, [-p.tz * k, 0, p.tx * k])
  }
  const solid = b.pack()
  return solid
}

// suburbs behind the quarantine wall
function outside(b, cx, cz, x, z) {
  let close = false
  for (const r of [3, 6, 10]) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) close ||= chunkKind(cx + Math.round(i * r), cz + Math.round(j * r)) > 0
  if (!close) return
  const rng = createRng(hash(cx, cz, 55))
  for (let i = 0; i < 3; i++) {
    const tall = rng.chance(0.12)
    const [w, d, h] = tall ? [rng.range(16, 26), rng.range(16, 24), rng.range(24, 80)] : [rng.range(9, 17), rng.range(9, 16), rng.range(4, 15)]
    const [mx, mz] = [x + 6 + (i % 2) * 18 + rng.range(-2, 6), z + 6 + Math.floor(i / 2) * 18 + rng.range(-2, 6)]
    if (wallIndex.dist(mx, mz) < Math.max(w, d) * 0.75 + 3) continue
    const s = style(tall ? TEX.GRID : h > 8 ? TEX.RUKO : TEX.HOUSE, rng.pick([[0.9, 0.86, 0.76], [0.8, 0.78, 0.72], [0.72, 0.8, 0.76], [0.86, 0.7, 0.6]]), 0, 0.3, 6)
    b.at(mx, 0, mz, { ry: rng.next() * 3 }, () => {
      for (const f of [SIDE.EAST, SIDE.WEST, SIDE.SOUTH, SIDE.NORTH]) b.side(f, -w / 2, 0, -d / 2, w / 2, h, d / 2, s)
      b.side(SIDE.TOP, -w / 2, h, -d / 2, w / 2, h, d / 2, h > 8 ? style(TEX.ROOF) : style(TEX.TILES, [0.6, 0.32, 0.22]))
    })
  }
}
