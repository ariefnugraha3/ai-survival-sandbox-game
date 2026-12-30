import { createRng, hash } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { TEX, style } from '../procedural/GeoBuilder.js'
import { DECK_HALF, DECK_Y, TOLL_Y, along, deckIndex, inGap, linesIn, medianAt, onPath, parkAt, riverIndex, roadIndex, streetAt, toll, tollIndex, trackIndex, waterAt, zoneOfChunk } from './city.js'
import { CHUNK_M, CURB } from './grid.js'

const WHITE = [1, 1, 1]
const PAINTED = style(TEX.PLATE, [0.62, 0.61, 0.57], 0, 0.25, 1.4)
const YELLOW = style(TEX.PLATE, [0.6, 0.42, 0.06], 0, 0.25, 1.4)
const KERB = [style(TEX.CONCRETE, [0.95, 0.94, 0.9], 0, 0.3), style(TEX.CONCRETE, [0.1, 0.1, 0.11], 0, 0.3)]
const STONE = style(TEX.CONCRETE, [0.8, 0.78, 0.74], 0, 0.3)
const STEEL = style(TEX.PIPE, [0.5, 0.42, 0.36], 0, 0.9, 3)
const TIE = style(TEX.CONCRETE, [0.72, 0.7, 0.67], 0, 0.2, 1.5)
const RAILING = style(TEX.PIPE, [0.62, 0.64, 0.6], 0, 0.4, 1)
const BANK = style(TEX.CONCRETE, [0.66, 0.64, 0.58], 0, 0.3)
const WATER = style(TEX.PAINT, [0.105, 0.085, 0.05], 0, 1, 7)
export const WATER_Y = -2.3

const [CURB_F, WALK_F, MAIN_F, RIVER_F, TRACK_F, PATH_F] = [2, 3, 4, 5, 6, 7]
const TAG = 8

// cuts a polygon where one of its fields crosses zero, fresh edges remember which field made them
function split(poly, f) {
  const [neg, pos] = [[], []]
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]]
    const inside = a[f] < 0
    ;(inside ? neg : pos).push(a)
    if (inside === b[f] < 0) continue
    const t = a[f] / (a[f] - b[f])
    const m = a.map((v, k) => v + (b[k] - v) * t)
    const [mine, other] = [m, m.slice()]
    mine[TAG] = f
    other[TAG] = a[TAG]
    ;(inside ? neg : pos).push(mine)
    ;(inside ? pos : neg).push(other)
  }
  return [neg, pos]
}
const area = (p) => {
  let sum = 0
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]]
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(sum) / 2
}

export function drawGround(b, L, level) {
  const { cx, cz } = L
  const [ox, oz] = [cx * CHUNK_M, cz * CHUNK_M]
  const n = level ? 12 : 16
  const step = CHUNK_M / n
  const D = DISTRICTS[L.district]
  const zone = zoneOfChunk(cx, cz)
  const wet = D.floor
  const tone = (k) => wet.map((v) => k + (1 - k) * v * 1.25)
  const tar = style(TEX.ASPHALT, tone(0.6), 0, 0.75, 6)
  const slabs = style(TEX.SIDEWALK, tone(0.6), 0, 0.6)
  const lane = zone.mood === 'villa' || zone.mood === 'house' ? style(TEX.PAVING, [0.66, 0.64, 0.62], 0, 0.4, 2) : style(TEX.CONCRETE, [0.86, 0.85, 0.82], 0, 0.5, 3)
  const grass = style(TEX.GRASS, [0.92, 0.95, 0.85], 0, 0.3, 4)
  const paved = style(TEX.PAVING, [0.72, 0.69, 0.66], 0, 0.4, 2)
  const yard = { park: grass, gov: grass, villa: grass, cbd: slabs, house: style(TEX.DIRT, [0.9, 0.9, 0.88], 0, 0.3, 4), kampung: style(TEX.DIRT, [0.86, 0.82, 0.78], 0, 0.3, 4) }[zone.mood] ?? style(TEX.CONCRETE, [0.76, 0.75, 0.72], 0, 0.5, 4)

  const field = new Array((n + 1) * (n + 1))
  const three = [0, 0, 0]
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const [x, z] = [i * step, j * step]
      const [wx, wz] = [x + ox, z + oz]
      streetAt(wx, wz, three)
      field[j * (n + 1) + i] = [x, z, three[0], three[1], three[2], riverIndex.dist(wx, wz), trackIndex.dist(wx, wz), onPath(wx, wz), 0]
    }
  }
  const top = (poly, y, s) => area(poly) > 0.004 && b.poly(poly.map((p) => [p[0], y, p[1]]), s, [0, 1, 0])
  // an upright strip under the edge that a cut left behind, facing away from the polygon's outside
  const drop = (poly, tags, y0, y1, s, fn) => {
    poly.forEach((a, i) => {
      if (!tags.includes(a[TAG])) return
      const c = poly[(i + 1) % poly.length]
      const [dx, dz] = [c[0] - a[0], c[1] - a[1]]
      const len = Math.hypot(dx, dz)
      if (len < 0.02) return
      let [mx, mz] = [0, 0]
      for (const p of poly) {
        mx += p[0] / poly.length
        mz += p[1] / poly.length
      }
      let [nx, nz] = [-dz / len, dx / len]
      if ((mx - a[0]) * nx + (mz - a[1]) * nz < 0) [nx, nz] = [-nx, -nz]
      b.poly([[a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]]], s, [nx, 0, nz])
      fn?.(a, c, len, a[TAG])
    })
  }
  const railing = (a, c, len, tag) => {
    if (tag === TRACK_F || level === 2) return
    for (const y of level ? [0.95] : [0.5, 0.95]) b.rod([a[0], y, a[1]], [c[0], y, c[1]], 0.03, RAILING, 3)
    b.box(a[0] - 0.04, 0, a[1] - 0.04, a[0] + 0.04, 1, a[1] + 0.04, RAILING)
  }

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const at = j * (n + 1) + i
      let rest = [field[at + n + 1], field[at + n + 2], field[at + 1], field[at]]
      let part
      ;[part, rest] = split(rest, CURB_F)
      if (part.length) {
        drop(part, [CURB_F], -CURB, 0, STONE)
        const [main, small] = split(part, MAIN_F)
        if (main.length) top(main, -CURB, tar)
        if (small.length) top(small, -CURB, lane)
      }
      if (!rest.length) continue
      ;[part, rest] = split(rest, WALK_F)
      if (part.length) {
        // the kerb stone
        const [near, far] = split(part.map((p) => { const q = p.slice(); q[PATH_F] = p[CURB_F] - 0.2; return q }), PATH_F)
        if (near.length) top(near, 0, STONE)
        if (far.length) top(far, 0, slabs)
      }
      if (!rest.length) continue
      ;[part, rest] = split(rest, TRACK_F)
      if (part.length) top(part, 0.02, style(TEX.BALLAST, WHITE, 0, 0.2, 3))
      if (!rest.length) continue
      ;[part, rest] = split(rest, RIVER_F)
      if (part.length) {
        top(part, WATER_Y, WATER)
        drop(part, [WALK_F, TRACK_F, RIVER_F], WATER_Y - 0.2, 0, BANK, railing)
      }
      if (!rest.length) continue
      const [mx, mz] = [ox + (i + 0.5) * step, oz + (j + 0.5) * step]
      ;[part, rest] = split(rest, PATH_F)
      if (part.length) top(part, 0, paved)
      if (rest.length) top(rest, 0, L.home ? (L.start ? paved : grass) : parkAt(mx, mz) ? grass : yard)
    }
  }
  roadsOn(b, L, level, ox, oz)
  tracksOn(b, L, level, ox, oz)
  decksOn(b, L, level, ox, oz)
}

const P = [{}, {}]
// a strip along a line, between two offsets to the right of it
function ribbon(b, line, s0, s1, o0, o1, y, s, ox, oz) {
  const [p, q] = [along(line, s0, P[0]), along(line, s1, P[1])]
  b.poly([[p.x - p.tz * o0 - ox, y, p.z + p.tx * o0 - oz], [q.x - q.tz * o0 - ox, y, q.z + q.tx * o0 - oz], [q.x - q.tz * o1 - ox, y, q.z + q.tx * o1 - oz], [p.x - p.tz * o1 - ox, y, p.z + p.tx * o1 - oz]], s, [0, 1, 0])
}
// upright strip on one offset, side tells where it faces
function skirt(b, line, s0, s1, o, y0, y1, side, s, ox, oz) {
  const [p, q] = [along(line, s0, P[0]), along(line, s1, P[1])]
  const [ax, az, cx, cz] = [p.x - p.tz * o - ox, p.z + p.tx * o - oz, q.x - q.tz * o - ox, q.z + q.tx * o - oz]
  const len = Math.hypot(cx - ax, cz - az) || 1
  b.poly([[ax, y0, az], [cx, y0, cz], [cx, y1, cz], [ax, y1, az]], s, [(-(cz - az) / len) * side, 0, ((cx - ax) / len) * side])
}
// short pieces of a line whose middle lies on this chunk
function pieces(index, L, size, fn) {
  for (const [line, [from, to]] of linesIn(index, L.cx, L.cz)) {
    for (let k = Math.floor(from / size); k * size < to; k++) {
      const [s0, s1] = [Math.max(0, k * size), Math.min(line.total, (k + 1) * size)]
      if (s1 - s0 < 0.05) continue
      const p = along(line, (s0 + s1) / 2, P[0])
      if (Math.floor(p.x / CHUNK_M) === L.cx && Math.floor(p.z / CHUNK_M) === L.cz) fn(line, s0, s1, k, p)
    }
  }
}

function roadsOn(b, L, level, ox, oz) {
  const y = 0.012 - CURB
  const strip = (r, s0, s1, o, w, s = PAINTED) => ribbon(b, r, s0, s1, o - w / 2, o + w / 2, y, s, ox, oz)
  pieces(roadIndex, L, 3, (r, s0, s1, k, p) => {
    const mid = (s0 + s1) / 2
    const track = r.cross.some(([a, c]) => mid > a - 2 && mid < c + 2)
    if (r.median && medianAt(r, mid)) {
      const m = r.median
      ribbon(b, r, s0, s1, -m + 0.24, m - 0.24, 0, style(TEX.GRASS, [0.9, 0.94, 0.8], 0, 0.3, 4), ox, oz)
      for (const [a, c, tone] of [[s0, mid, 0], [mid, s1, 1]]) {
        for (const side of [-1, 1]) {
          ribbon(b, r, a, c, side * (m - 0.24), side * m, 0, KERB[tone], ox, oz)
          skirt(b, r, a, c, side * m, -CURB, 0, side, KERB[tone], ox, oz)
        }
      }
      for (const [s, dir] of [[s0, -1], [s1, 1]]) {
        if (medianAt(r, mid + dir * 3)) continue
        const e = along(r, s, P[0])
        b.poly([[e.x + e.tz * m - ox, -CURB, e.z - e.tx * m - oz], [e.x - e.tz * m - ox, -CURB, e.z + e.tx * m - oz], [e.x - e.tz * m - ox, 0, e.z + e.tx * m - oz], [e.x + e.tz * m - ox, 0, e.z - e.tx * m - oz]], KERB[0], [e.tx * dir, 0, e.tz * dir])
      }
    }
    if (r.rank < 2 || r.cls === 'ramp') return
    const junction = inGap(r, mid, 1)
    if (!junction && !track) {
      if (r.cls === 'raya') {
        const w = (r.half - r.median) / 3
        for (const side of [-1, 1]) {
          strip(r, s0, s1, side * (r.half - 0.35), 0.13)
          if (r.median) strip(r, s0, s1, side * (r.median + 0.35), 0.13, YELLOW)
          if (k % 3 !== 2) for (const i of [1, 2]) strip(r, s0, s1, side * (r.median + w * i), 0.13)
        }
      } else if (k % 3 !== 2) strip(r, s0, s1, 0, 0.13)
    }
    // the way across at every real junction
    for (const [a, c, rank] of r.gaps) {
      if (rank < 2 || r.cls === 'ring') continue
      for (const [s, dir] of [[a - 5.4, 1], [c + 2.4, -1]]) {
        if (mid < s || mid >= s + 3 || s < 1 || s + 3 > r.total - 1) continue
        for (let o = -r.half + 0.5; o < r.half - 0.4; o += 1.05) strip(r, s, s + 3, o + 0.25, 0.5)
        const stop = dir > 0 ? s - 1.4 : s + 4
        ribbon(b, r, stop, stop + 0.35, dir > 0 ? -r.half + 0.4 : r.median, dir > 0 ? -r.median : r.half - 0.4, y, PAINTED, ox, oz)
      }
    }
  })
  // parapets where a street crosses the water
  for (const [r, [from, to]] of linesIn(roadIndex, L.cx, L.cz)) {
    for (const [a, c] of r.over) {
      for (let s = Math.max(0, a - 1.5, from - 3); s < Math.min(r.total, c + 1.5, to + 3); s += 2) {
        const p = along(r, s + 1, P[0])
        if (Math.floor(p.x / CHUNK_M) !== L.cx || Math.floor(p.z / CHUNK_M) !== L.cz) continue
        for (const side of [-1, 1]) {
          const e = side * (r.outer - 0.12)
          const [x, z] = [p.x - p.tz * e, p.z + p.tx * e]
          if (Math.abs(waterAt(x - p.tz * side * 0.4, z + p.tx * side * 0.4)) > 1.6 || roadIndex.dist(x, z, false, r.id) < 1) continue
          b.at(x - ox, 0, z - oz, { ry: Math.atan2(-p.tz, p.tx) }, () => {
            b.box(-1.01, 0, -0.1, 1.01, 0.7, 0.1, STONE, 3)
            b.box(-1.01, 0.9, -0.05, 1.01, 0.98, 0.05, style(TEX.PIPE, [0.1, 0.32, 0.2], 0, 0.5, 1), 3, true)
            b.box(-0.9, 0.7, -0.08, -0.7, 1.05, 0.08, STONE)
          })
        }
      }
    }
  }
}

function tracksOn(b, L, level, ox, oz) {
  pieces(trackIndex, L, 3.6, (r, s0, s1, k, p) => {
    const flush = roadIndex.dist(p.x, p.z) < 0.5
    const y = flush ? -CURB + 0.035 : 0.24
    for (const o of [-1.9 - 0.55, -1.9 + 0.55, 1.9 - 0.55, 1.9 + 0.55]) {
      ribbon(b, r, s0, s1, o - 0.04, o + 0.04, y, STEEL, ox, oz)
      if (!flush && level < 2) for (const side of [-1, 1]) skirt(b, r, s0, s1, o + side * 0.04, 0.12, y, side, STEEL, ox, oz)
    }
    if (flush) return
    const n = level ? 3 : 5
    for (let i = 0; i < n; i++) {
      const e = along(r, s0 + ((i + 0.5) / n) * (s1 - s0), P[0])
      for (const o of [-1.9, 1.9]) b.at(e.x - e.tz * o - ox, 0, e.z + e.tx * o - oz, { ry: Math.atan2(-e.tz, e.tx) }, () => b.box(-0.12, 0, -1, 0.12, 0.13, 1, TIE))
    }
  })
}

// the elevated railway and the toll road
function decksOn(b, L, level, ox, oz) {
  const deck = style(TEX.CONCRETE, [0.86, 0.85, 0.82], 0, 0.3, 3)
  const under = style(TEX.CONCRETE, [0.6, 0.59, 0.57], 0, 0.3, 3)
  const slab = (r, s0, s1, y, half, top, wall) => {
    ribbon(b, r, s0, s1, -half, half, y, top, ox, oz)
    const [p, q] = [along(r, s0, P[0]), along(r, s1, P[1])]
    const at = (e, o, h) => [e.x - e.tz * o - ox, h, e.z + e.tx * o - oz]
    b.poly([at(p, -half * 0.72, y - 1.5), at(q, -half * 0.72, y - 1.5), at(q, half * 0.72, y - 1.5), at(p, half * 0.72, y - 1.5)], under, [0, -1, 0])
    for (const side of [-1, 1]) {
      skirt(b, r, s0, s1, side * half, y - 0.6, y + wall, side, deck, ox, oz)
      skirt(b, r, s0, s1, side * (half - 0.2), y, y + wall, -side, deck, ox, oz)
      ribbon(b, r, s0, s1, side * (half - 0.2), side * half, y + wall, deck, ox, oz)
      b.poly([at(p, side * half, y - 0.6), at(q, side * half, y - 0.6), at(q, side * half * 0.72, y - 1.5), at(p, side * half * 0.72, y - 1.5)], under, [0, -1, 0])
    }
  }
  pieces(deckIndex, L, 6, (r, s0, s1, k) => {
    slab(r, s0, s1, DECK_Y, DECK_HALF, style(TEX.BALLAST, WHITE, 0, 0.2, 3), 0.9)
    for (const o of [-1.9 - 0.55, -1.9 + 0.55, 1.9 - 0.55, 1.9 + 0.55]) ribbon(b, r, s0, s1, o - 0.04, o + 0.04, DECK_Y + 0.25, STEEL, ox, oz)
    if (k % 6 || level === 2) return
    const p = along(r, s0, P[0])
    const mast = style(TEX.PIPE, [0.42, 0.5, 0.44], 0, 0.4, 1)
    b.at(p.x - ox, DECK_Y, p.z - oz, { ry: Math.atan2(p.tx, p.tz) }, () => {
      for (const x of [-4, 4]) b.box(x - 0.1, 0, -0.1, x + 0.1, 6.2, 0.1, mast)
      b.box(-4, 5.9, -0.08, 4, 6.1, 0.08, mast, 4, true)
    })
  })
  pieces(tollIndex, L, 6, (r, s0, s1) => {
    slab(r, s0, s1, TOLL_Y, toll.half, style(TEX.ASPHALT, WHITE, 0, 0.7, 6), 0.95)
    ribbon(b, r, s0, s1, -0.3, 0.3, TOLL_Y + 0.5, STONE, ox, oz)
    for (const side of [-1, 1]) skirt(b, r, s0, s1, side * 0.3, TOLL_Y, TOLL_Y + 0.5, side, STONE, ox, oz)
    for (const o of [-4.2, 4.2]) ribbon(b, r, s0, s0 + 3, o - 0.07, o + 0.07, TOLL_Y + 0.01, PAINTED, ox, oz)
  })
}

export function scraps(b, L, level) {
  if (level === 2) return
  const rng = createRng(hash(L.cx, L.cz, 5))
  const paper = style(TEX.PLATE, [0.55, 0.53, 0.47], 0, 0.1, 1)
  const [ox, oz] = [L.cx * CHUNK_M, L.cz * CHUNK_M]
  for (let i = L.home ? 4 : 16; i > 0; i--) {
    const [x, z] = [rng.range(1, 35), rng.range(1, 35)]
    const d = roadIndex.dist(x + ox, z + oz)
    if (Math.abs(d) < 0.4 || waterAt(x + ox, z + oz) < 0.5) continue
    b.at(x, (d < 0 ? -CURB : 0) + 0.02, z, { ry: rng.next() * 6 }, () => b.side(2, 0, 0, 0, 0.21, 0, 0.29, paper))
  }
}
