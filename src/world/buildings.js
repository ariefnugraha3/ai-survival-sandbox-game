import { createRng, hash } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { BOARDS, NAMES, NAME_LIST, SIDE, SIGNS, TEX, shade, style } from '../procedural/GeoBuilder.js'
import { drawCar } from '../procedural/vehicles.js'
import { GROUND_FLOOR as G, STOREY } from './grid.js'
import { fit, shopOf } from './shapes.js'

export const WHITE = [1, 1, 1]
export const DARK = [0.34, 0.35, 0.37]
export const SIDES = [SIDE.EAST, SIDE.WEST, SIDE.SOUTH, SIDE.NORTH]
export const IRON = style(TEX.PIPE, [0.2, 0.2, 0.21], 0, 0.5, 1)
export const TRIM = style(TEX.CONCRETE, [0.86, 0.84, 0.8], 0, 0.3)
export const PALE = style(TEX.MARBLE, [0.97, 0.96, 0.93], 0, 0.5, 4)
const CONTAINER_COLORS = [[0.52, 0.16, 0.11], [0.12, 0.25, 0.38], [0.55, 0.38, 0.1], [0.22, 0.32, 0.24], [0.48, 0.48, 0.47], [0.32, 0.2, 0.16]]
const PLASTERS = [[0.95, 0.92, 0.86], [0.9, 0.84, 0.7], [0.72, 0.84, 0.74], [0.9, 0.72, 0.6], [0.66, 0.78, 0.86], [0.92, 0.82, 0.5], [0.78, 0.76, 0.74], [0.86, 0.62, 0.52], [0.62, 0.74, 0.62]]
const ROOFS = [[0.78, 0.36, 0.22], [0.62, 0.3, 0.2], [0.5, 0.27, 0.2], [0.7, 0.42, 0.28], [0.42, 0.3, 0.26]]
const CLOTH = [[0.1, 0.28, 0.62], [0.72, 0.42, 0.06], [0.5, 0.07, 0.06], [0.08, 0.32, 0.18], [0.62, 0.6, 0.56]]
const FLAG = [style(TEX.PLATE, [0.72, 0.03, 0.03], 0, 0.1, 2), style(TEX.PLATE, [0.9, 0.9, 0.88], 0, 0.1, 2)]

const span = (i, r) => (i === SIDE.EAST || i === SIDE.WEST ? r[3] - r[1] : r[2] - r[0])
// walls of an upright box, the pattern starts at every corner and ends at the next one
export function walls(b, r, y0, y1, tex, tint = WHITE, { unit = 3, tile = 6, kv = 6, seed = 0, ov = 0, sides = SIDES, seg = 5, extra = null } = {}) {
  for (const i of sides) {
    const len = span(i, r)
    const n = Math.max(1, Math.round(len / unit))
    const start = { [SIDE.EAST]: r[3], [SIDE.WEST]: -r[1], [SIDE.SOUTH]: -r[0], [SIDE.NORTH]: r[2] }[i]
    b.side(i, r[0], y0, r[1], r[2], y1, r[3], style(tex, tint, 0, 0.4, (tile * len) / (n * unit), { kv, ov: ov - y0, ou: start, m: seed, ...extra }), seg)
  }
}
const lid = (b, r, y, s = style(TEX.ROOF, [0.95, 0.95, 0.95], 0, 0.4, 5)) => b.side(SIDE.TOP, r[0], y, r[1], r[2], y, r[3], s, 5)
const grown = (r, k) => [r[0] - k, r[1] - k, r[2] + k, r[3] + k]
export const rectOf = (B) => [-B.w / 2, -B.d / 2, B.w / 2, B.d / 2]
export const band = (b, r, y0, y1, k, s = TRIM) => b.box(r[0] - k, y0, r[1] - k, r[2] + k, y1, r[3] + k, s, 6, true)

// roof with four slopes, cut lets it end in a flat ridge
export function hip(b, r, y, h, s, over = 0.6, cut = 0) {
  const [x0, z0, x1, z1] = grown(r, over)
  const half = Math.min(x1 - x0, z1 - z0) / 2 - cut
  const [a, c, d, e] = [x0 + half, z0 + half, x1 - half, z1 - half]
  const t = y + h
  b.slope([[x0, y, z1], [x1, y, z1], [d, t, e], [a, t, e]], s)
  b.slope([[x1, y, z1], [x1, y, z0], [d, t, c], [d, t, e]], s)
  b.slope([[x1, y, z0], [x0, y, z0], [a, t, c], [d, t, c]], s)
  b.slope([[x0, y, z0], [x0, y, z1], [a, t, e], [a, t, c]], s)
  if (cut) b.poly([[a, t, e], [d, t, e], [d, t, c], [a, t, c]], s, [0, 1, 0])
  b.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], style(TEX.WOOD, [0.34, 0.3, 0.28]), [0, -1, 0])
}
// ridge from left to right, wall fills the two gables
export function gable(b, r, y, h, s, wall, over = 0.5) {
  const [x0, z0, x1, z1] = [r[0] - over * 0.5, r[1] - over, r[2] + over * 0.5, r[3] + over]
  const [m, t, low] = [(z0 + z1) / 2, y + h, y - (h * over) / ((r[3] - r[1]) / 2)]
  b.slope([[x0, low, z1], [x1, low, z1], [x1, t, m], [x0, t, m]], s)
  b.slope([[x1, low, z0], [x0, low, z0], [x0, t, m], [x1, t, m]], s)
  const dim = { ...s, c: shade(s.c, 0.45) }
  b.slope([[x1, low - 0.04, z1], [x0, low - 0.04, z1], [x0, t - 0.04, m], [x1, t - 0.04, m]], dim)
  b.slope([[x0, low - 0.04, z0], [x1, low - 0.04, z0], [x1, t - 0.04, m], [x0, t - 0.04, m]], dim)
  if (!wall) return
  b.poly([[r[2], y, r[3]], [r[2], y, r[1]], [r[2], t - 0.05, m]], wall)
  b.poly([[r[0], y, r[1]], [r[0], y, r[3]], [r[0], t - 0.05, m]], wall)
}
export function dome(b, x, y, z, r, s, { h = r, sides = 16, rows = 5, base = 0 } = {}) {
  let last = [r * Math.cos(base), y]
  for (let i = 1; i <= rows; i++) {
    const a = base + ((Math.PI / 2 - base) * i) / rows
    const now = [Math.max(0.02, r * Math.cos(a)), y + h * (Math.sin(a) - Math.sin(base))]
    b.cyl(x, last[1], z, last[0], now[1], s, { r1: now[0], sides, caps: false })
    last = now
  }
  return last[1]
}
export function flag(b, x, y, z, h, size = 1.6) {
  b.cyl(x, y, z, 0.06, y + h, style(TEX.PIPE, [0.8, 0.8, 0.8], 0, 0.7, 1), { sides: 5, caps: false })
  for (const [k, s] of [[0, FLAG[0]], [1, FLAG[1]]]) {
    const t = y + h - 0.1 - k * size * 0.33
    b.sheet([[x, t - size * 0.33, z], [x + size * 0.5, t - size * 0.38, z + 0.12], [x + size * 0.5, t - 0.06, z + 0.12], [x, t, z]], s)
    b.sheet([[x + size * 0.5, t - size * 0.38, z + 0.12], [x + size, t - size * 0.3, z - 0.05], [x + size, t + 0.02, z - 0.05], [x + size * 0.5, t - 0.06, z + 0.12]], s)
  }
}
// round water tank on a low stand, one on nearly every flat roof
function toren(b, x, y, z, rng) {
  const s = style(TEX.PAINT, rng.pick([[0.75, 0.32, 0.05], [0.55, 0.57, 0.6], [0.1, 0.25, 0.5]]), 0, 0.5, 2)
  b.box(x - 0.6, y, z - 0.6, x + 0.6, y + 0.5, z + 0.6, IRON)
  b.cyl(x, y + 0.5, z, 0.55, y + 1.7, s, { sides: 9 })
  b.cyl(x, y + 1.7, z, 0.55, y + 1.95, s, { sides: 9, r1: 0.18 })
}
function flatRoof(b, r, y, rng, level, wall = style(TEX.PLASTER, [0.7, 0.68, 0.64], 0, 0.3)) {
  const [x0, z0, x1, z1] = r
  lid(b, r, y)
  for (const q of [[x0, z0, x1, z0 + 0.2], [x0, z1 - 0.2, x1, z1], [x0, z0 + 0.2, x0 + 0.2, z1 - 0.2], [x1 - 0.2, z0 + 0.2, x1, z1 - 0.2]]) b.box(q[0], y - 0.01, q[1], q[2], y + 0.8, q[3], wall, 6)
  if (level === 2 || x1 - x0 < 5) return
  toren(b, rng.range(x0 + 1.2, x1 - 1.2), y, rng.range(z0 + 1.2, z1 - 1.2), rng)
  if (level) return
  if (rng.chance(0.5)) {
    const [x, z] = [rng.range(x0 + 1, x1 - 1), rng.range(z0 + 1, z1 - 1)]
    b.cyl(x, y, z, 0.03, y + 3.6, IRON, { sides: 4, caps: false })
    for (const k of [2.2, 2.8, 3.4]) b.box(x - 0.5, y + k, z - 0.02, x + 0.5, y + k + 0.03, z + 0.02, IRON, Infinity, true)
  }
  if (rng.chance(0.4)) {
    const [x, z] = [rng.range(x0 + 1, x1 - 1), rng.range(z0 + 1, z1 - 1)]
    b.at(x, y + 0.9, z, { rx: 0.9, ry: 2.6 }, () => b.cyl(0, 0, 0, 0.1, 0.22, style(TEX.PAINT, [0.7, 0.7, 0.68], 0, 0.5, 2), { sides: 9, r1: 0.6 }))
  }
}
function awning(b, x0, x1, z, y, out, cloth) {
  b.sheet([[x0, y - out * 0.42, z + out], [x1, y - out * 0.42, z + out], [x1, y, z], [x0, y, z]], cloth)
}
function signOn(b, x0, x1, y0, y1, z, n, lit) {
  b.box(x0 - 0.06, y0 - 0.06, z, x1 + 0.06, y1 + 0.06, z + 0.16, style(TEX.PLATE, [0.14, 0.14, 0.15]), Infinity, true)
  b.picture(SIDE.SOUTH, x0, y0, z, x1, y1, z + 0.175, style(TEX.SIGN, WHITE, lit ? 0.8 : 0, 0.4), SIGNS, n)
}
// board with an official name, the frame keeps the shape of the lettering
export function board(b, x0, x1, y0, y1, z, text, lit = 0.5, face = SIDE.SOUTH) {
  const n = NAME_LIST.indexOf(text.toUpperCase())
  const w = Math.min(x1 - x0, (y1 - y0) * 9)
  const m = (x0 + x1) / 2
  b.picture(face, m - w / 2, y0, z - 0.1, m + w / 2, y1, z, style(TEX.NAME, WHITE, lit, 0.4), NAMES, Math.max(0, n))
}
function column(b, x, z, y0, y1, r, s) {
  b.cyl(x, y0, z, r * 1.35, y0 + 0.25, s, { sides: 10 })
  b.cyl(x, y0 + 0.25, z, r, y1 - 0.25, s, { sides: 12, r1: r * 0.86, caps: false })
  b.cyl(x, y1 - 0.25, z, r * 0.9, y1, s, { sides: 10, r1: r * 1.4 })
}

const draw = {
  shack(b, B, rng, D, level) {
    const r = rectOf(B)
    const tint = rng.pick(PLASTERS)
    const bare = rng.chance(0.3)
    const kv = B.floors === 1 ? 5.8 : 5.4
    walls(b, r, 0, B.h, TEX.HOUSE, tint, { kv, seed: rng.next(), sides: [SIDE.SOUTH], seg: 3 })
    const side = bare ? [TEX.ZINC, [0.8, 0.78, 0.76], { unit: 2, tile: 2, kv: 2 }] : [TEX.PLASTER, tint, {}]
    walls(b, r, 0, B.h, side[0], side[1], { ...side[2], sides: [SIDE.EAST, SIDE.WEST, SIDE.NORTH], seg: 3 })
    const roof = rng.next()
    const tiles = style(TEX.TILES, rng.pick(ROOFS), 0, 0.3, 2.4)
    const sheet = style(TEX.ZINC, rng.pick([[0.62, 0.62, 0.64], [0.66, 0.5, 0.42], [0.5, 0.56, 0.6]]), 0, 0.5, 2)
    if (roof < 0.42) gable(b, r, B.h, 1.3, tiles, style(TEX.PLASTER, shade(tint, 0.9), 0, 0.3, 6))
    else if (roof < 0.86) {
      const [x0, z0, x1, z1] = grown(r, 0.35)
      b.slope([[x0, B.h - 0.1, z1], [x1, B.h - 0.1, z1], [x1, B.h + 0.8, z0], [x0, B.h + 0.8, z0]], sheet)
      b.poly([[x1, B.h - 0.14, z1], [x0, B.h - 0.14, z1], [x0, B.h + 0.76, z0], [x1, B.h + 0.76, z0]], { ...sheet, c: shade(sheet.c, 0.4) })
      for (const [x, k] of [[r[0], -1], [r[2], 1]]) b.poly([[x, B.h - 0.05, r[3]], [x, B.h - 0.05, r[1]], [x, B.h + 0.72, r[1]]], style(TEX.PLASTER, tint, 0, 0.3, 6), [k, 0, 0])
      b.poly([[r[2], B.h - 0.05, r[1]], [r[0], B.h - 0.05, r[1]], [r[0], B.h + 0.72, r[1]], [r[2], B.h + 0.72, r[1]]], style(TEX.PLASTER, tint, 0, 0.3, 6), [0, 0, -1])
    } else flatRoof(b, r, B.h, rng, level)
    if (level === 2) return
    if (rng.chance(0.55)) awning(b, r[0] + 0.2, r[2] - 0.2, r[3], 2.5, 1.1, rng.chance(0.5) ? sheet : style(TEX.PLATE, rng.pick(CLOTH), 0, 0.15, 2))
    if (B.floors > 1) {
      b.box(r[0], 2.72, r[3], r[2], 2.84, r[3] + 0.75, TRIM, 4, true)
      for (let x = r[0] + 0.05; x < r[2]; x += level ? 1.6 : 0.4) b.box(x, 2.84, r[3] + 0.68, x + 0.04, 3.7, r[3] + 0.72, IRON)
      b.box(r[0], 3.7, r[3] + 0.66, r[2], 3.76, r[3] + 0.74, IRON, 4, true)
      if (!level) laundry(b, r[0] + 0.4, r[2] - 0.4, 4.6, r[3] + 0.5, rng)
    } else if (!level && rng.chance(0.35)) laundry(b, r[0] + 0.3, r[2] - 0.3, 2.2, r[3] + 0.9, rng)
  },
  house(b, B, rng, D, level) {
    const r = rectOf(B)
    const tint = rng.pick(PLASTERS)
    const roof = style(TEX.TILES, rng.pick(ROOFS), 0, 0.3, 2.4)
    walls(b, r, 0, B.h, TEX.HOUSE, tint, { kv: 6.6, seed: rng.next(), sides: [SIDE.SOUTH], seg: 3 })
    walls(b, r, 0, B.h, TEX.HOUSE, tint, { kv: 6.6, ov: 3.3, sides: [SIDE.EAST, SIDE.WEST], seg: 3 })
    walls(b, r, 0, B.h, TEX.PLASTER, tint, { sides: [SIDE.NORTH], seg: 3 })
    rng.chance(0.6) ? hip(b, r, B.h, Math.min(B.w, B.d) * 0.34, roof, 0.7) : gable(b, r, B.h, B.d * 0.3, roof, style(TEX.PLASTER, tint, 0, 0.3, 6))
    if (level < 2) {
      // porch on two posts
      const [a, c] = rng.chance(0.5) ? [r[0], r[0] + B.w * 0.55] : [r[2] - B.w * 0.55, r[2]]
      const z = r[3] + 1.5
      for (const x of [a + 0.2, c - 0.2]) b.box(x - 0.13, 0, z - 0.13, x + 0.13, 2.75, z + 0.13, style(TEX.PLASTER, [0.95, 0.94, 0.9], 0, 0.3))
      b.slope([[a - 0.2, 2.65, z + 0.4], [c + 0.2, 2.65, z + 0.4], [c + 0.2, 3.25, r[3]], [a - 0.2, 3.25, r[3]]], roof)
      b.poly([[c + 0.2, 2.6, z + 0.4], [a - 0.2, 2.6, z + 0.4], [a - 0.2, 3.2, r[3]], [c + 0.2, 3.2, r[3]]], style(TEX.WOOD, [0.5, 0.45, 0.4]))
      b.box(a, 0, r[3], c, 0.12, z + 0.2, style(TEX.MARBLE, [0.72, 0.5, 0.42], 0, 0.6, 2))
    }
    fences(b, B, rng, level, tint)
  },
  villa(b, B, rng, D, level) {
    const r = rectOf(B)
    const tint = rng.pick([[0.98, 0.97, 0.93], [0.95, 0.9, 0.78], [0.9, 0.9, 0.88]])
    const roof = style(TEX.TILES, rng.pick(ROOFS), 0, 0.3, 2.4)
    walls(b, r, 0, B.h, TEX.COLONIAL, tint, { kv: 6.6, seed: rng.next(), seg: 4 })
    band(b, r, 0, 0.5, 0.06, style(TEX.CONCRETE, [0.5, 0.48, 0.46]))
    hip(b, r, B.h, Math.min(B.w, B.d) * 0.42, roof, 1)
    // a lower wing with its own roof
    const wing = [r[0] + B.w * 0.1, r[3], r[0] + B.w * 0.5, r[3] + 2.6]
    walls(b, wing, 0, 3.2, TEX.COLONIAL, tint, { kv: 6.6, sides: [SIDE.EAST, SIDE.WEST, SIDE.SOUTH], seg: 4 })
    hip(b, [wing[0], wing[1] - 2.6, wing[2], wing[3]], 3.2, 1.7, roof, 0.6)
    if (level < 2) for (const x of [r[2] - 1, r[2] - 4.4]) column(b, x, r[3] + 2, 0, 3, 0.18, style(TEX.PLASTER, WHITE, 0, 0.3))
    b.box(r[2] - 5, 3, r[3], r[2] - 0.4, 3.2, r[3] + 2.4, TRIM, 4, true)
    fences(b, B, rng, level, tint)
  },
  ruko(b, B, rng, D, level) {
    const r = rectOf(B)
    const low = B.shop ? r[0] + 9 : r[0]
    const roofline = B.h
    const plain = style(TEX.PLASTER, [0.8, 0.78, 0.73], 0, 0.3, 6)
    const seed = rng.next()
    for (let i = 0; i < B.n; i++) {
      const [x0, x1] = [r[0] + i * 4.5, r[0] + (i + 1) * 4.5]
      const tint = rng.pick(PLASTERS)
      const open = x1 <= low + 0.01
      if (!open) b.side(SIDE.SOUTH, x0, 0, r[1], x1, G, r[3], style(TEX.SHOP, WHITE, 0, 0.4, 9, { kv: G, ou: rng.int(0, 1) * 4.5 - x0, m: seed }), 3)
      if (B.h > G + 0.1) {
        b.side(SIDE.SOUTH, x0, G, r[1], x1, B.h, r[3], style(TEX.RUKO, tint, 0, 0.4, 9, { ou: -x0, kv: 6, ov: -G, m: rng.next() }), 4)
        b.side(SIDE.NORTH, x0, G, r[1], x1, B.h, r[3], style(TEX.RUKO, shade(tint, 0.9), 0, 0.4, 9, { ou: x1, kv: 6, ov: -G, m: rng.next() }), 5)
      }
      b.side(SIDE.NORTH, x0, 0, r[1], x1, G, r[3], plain, 4)
      if (level < 2) {
        signOn(b, x0 + 0.35, x1 - 0.35, 3.25, 4.05, r[3] + 0.02, rng.int(0, 15), rng.chance(0.4))
        if (!open && rng.chance(0.5)) awning(b, x0 + 0.2, x1 - 0.2, r[3], 3.1, 1.3, style(TEX.PLATE, rng.pick(CLOTH), 0, 0.15, 2))
        for (let f = 1; f < B.floors; f++) {
          const y = G + (f - 1) * STOREY
          b.box(x0 + 0.02, y - 0.06, r[3], x1 - 0.02, y + 0.06, r[3] + 0.5, TRIM, 6, true)
          if (!level && rng.chance(0.7)) {
            const x = rng.range(x0 + 0.4, x1 - 1.3)
            b.box(x, y + 0.12, r[3], x + 0.8, y + 0.68, r[3] + 0.34, style(TEX.TECH, [0.86, 0.85, 0.82], 0, 0.3, 1.4), Infinity, true)
          }
        }
        if (!level && B.floors > 2 && rng.chance(0.3)) {
          // upright sign box
          b.box(x1 - 0.3, G + 0.6, r[3], x1 - 0.12, G + 3.8, r[3] + 1.2, style(TEX.PLATE, [0.12, 0.12, 0.13]), Infinity, true)
          for (const f of [SIDE.EAST, SIDE.WEST]) b.picture(f, x1 - 0.315, G + 0.7, r[3] + 0.1, x1 - 0.105, G + 3.7, r[3] + 1.12, style(TEX.SIGN, WHITE, 0.8, 0.4), SIGNS, rng.int(0, 15))
        }
      }
    }
    for (const i of [SIDE.EAST, SIDE.WEST]) walls(b, r, 0, roofline, TEX.PLASTER, [0.84, 0.82, 0.78], { sides: [i], seg: 4 })
    flatRoof(b, r, roofline, rng, level)
    if (B.shop) room(b, B, rng, level)
  },
  slab(b, B, rng, D, level) {
    const r = rectOf(B)
    const look = rng.weighted({ OFFICE: 4, GRID: 4, RUKO: 2, COLONIAL: 1 })
    const tint = rng.pick(PLASTERS)
    walls(b, r, 0, G, rng.chance(0.6) ? TEX.SHOP : TEX.OFFICE, WHITE, { tile: 9, unit: 4.5, kv: G, seed: rng.next(), sides: [SIDE.SOUTH], seg: 3 })
    walls(b, r, 0, G, TEX.PLASTER, [0.8, 0.78, 0.74], { sides: [SIDE.EAST, SIDE.WEST, SIDE.NORTH], seg: 4 })
    walls(b, r, G, B.h, TEX[look], tint, { seed: rng.next(), tile: look === 'RUKO' ? 9 : 6, unit: look === 'RUKO' ? 4.5 : 3 })
    band(b, r, G - 0.15, G + 0.12, 0.15)
    band(b, r, B.h - 0.4, B.h, 0.2)
    if (level < 2) {
      if (rng.chance(0.5)) for (let f = 1; f < B.floors; f++) band(b, r, G + f * STOREY - 0.14, G + f * STOREY + 0.02, 0.45)
      const w = Math.min(4, B.w / 3)
      b.box(-w, 3.2, r[3], w, 3.55, r[3] + 3, TRIM, 4, true)
      for (const x of [-w + 0.2, w - 0.2]) b.cyl(x, 0, r[3] + 2.7, 0.15, 3.2, PALE, { sides: 8, caps: false })
      signOn(b, -Math.min(4.6, w * 1.3), Math.min(4.6, w * 1.3), G + 0.35, G + 1.3, r[3] + 0.03, rng.int(0, 15), true)
    }
    flatRoof(b, r, B.h, rng, level)
    if (B.floors > 5 && rng.chance(0.4)) billboard(b, 0, B.h, r[3] - 1, Math.min(8, B.w - 2), 4, rng)
  },
  tower(b, B, rng, D, level) {
    const r = rectOf(B)
    const look = rng.weighted({ OFFICE: 6, GRID: 4 })
    const tint = rng.pick([[0.9, 0.9, 0.88], [0.86, 0.82, 0.74], [0.75, 0.77, 0.8]])
    const podium = G + STOREY * rng.int(1, 3)
    walls(b, r, 0, G, TEX.SHOP, WHITE, { tile: 9, unit: 4.5, kv: G, seed: rng.next(), seg: 3 })
    walls(b, r, G, podium, rng.pick([TEX.GRID, TEX.OFFICE]), tint, { seed: rng.next() })
    band(b, r, podium - 0.4, podium + 0.5, 0.25)
    lid(b, r, podium + 0.5)
    const seed = rng.next()
    let q = grown(r, -rng.pick([2, 3, 4.5]))
    let y = podium
    const steps = rng.int(1, 3)
    for (let i = 0; i < steps; i++) {
      const top = i === steps - 1 ? B.h : y + (B.h - y) * rng.range(0.45, 0.75)
      walls(b, q, y, top, TEX[look], tint, { seed, seg: 9 })
      if (level < 2 && look === 'OFFICE' && i === 0) for (const x of [q[0], q[2]]) for (const z of [q[1], q[3]]) b.box(x - 0.35, y, z - 0.35, x + 0.35, top + 0.6, z + 0.35, TRIM, 9)
      band(b, q, top - 0.6, top + 0.5, 0.2)
      lid(b, q, top + 0.5)
      y = top
      q = grown(q, -rng.pick([1.5, 3]))
    }
    const core = grown(q, -1)
    b.box(core[0], B.h, core[1], core[2], B.h + 3.4, core[3], TRIM, 6)
    signOn(b, -4.4, 4.4, B.h - 2.6, B.h - 0.9, r[3] - 1.9 > q[3] ? q[3] + 1.6 : q[3] + 0.1, rng.int(0, 15), true)
    if (rng.chance(0.6)) {
      b.cyl(0, B.h + 3.4, 0, 0.4, B.h + 14, IRON, { r1: 0.06, sides: 6 })
      b.box(-0.25, B.h + 14, -0.25, 0.25, B.h + 14.5, 0.25, style(TEX.PLATE, [1, 0.08, 0.05], 8))
    }
  },
  gov(b, B, rng, D, level) {
    const r = rectOf(B)
    walls(b, r, 0, B.h, TEX.COLONIAL, [0.96, 0.95, 0.9], { kv: 6.6, seed: rng.next() })
    band(b, r, 0, 0.6, 0.08, style(TEX.MARBLE, [0.5, 0.48, 0.46], 0, 0.5, 3))
    band(b, r, B.h - 0.3, B.h, 0.35)
    hip(b, r, B.h, B.d * 0.32, style(TEX.TILES, [0.66, 0.27, 0.17], 0, 0.3, 2.4), 1.2)
    portico(b, 4.5, r[3], 3.2, 3.9, 4)
    if (level < 2) {
      board(b, -2.8, 2.8, 4.5, 5.3, r[3] + 0.1, B.name ?? 'Kantor Kelurahan', 0)
      flag(b, B.w * 0.32, 0, r[3] + 4.6, 9)
    }
  },
  depot(b, B, rng, D, level) {
    const r = rectOf(B)
    const tint = rng.pick([[0.62, 0.66, 0.7], [0.4, 0.5, 0.62], [0.55, 0.62, 0.5], [0.72, 0.68, 0.6]])
    walls(b, r, 0, 1.4, TEX.PLASTER, [0.7, 0.68, 0.64], { seg: 4 })
    walls(b, r, 1.4, B.h, TEX.ZINC, tint, { unit: 2, tile: 2, kv: 2, seg: 5 })
    b.at(0, 0, 0, { ry: Math.PI / 2 }, () => gable(b, [r[1], r[0], r[3], r[2]], B.h, 2, style(TEX.ZINC, shade(tint, 0.85), 0, 0.5, 2), style(TEX.ZINC, tint, 0, 0.5, 2)))
    const door = style(TEX.CONTAINER, rng.pick(CONTAINER_COLORS), 0, 0.4, 2.4)
    b.box(-2.6, 0, r[3], 2.6, 4.2, r[3] + 0.1, door, 3)
    b.box(-2.9, 4.2, r[3], 2.9, 4.6, r[3] + 0.4, style(TEX.HAZARD), 3, true)
    if (level < 2) board(b, -2.4, 2.4, 5, 5.7, r[3] + 0.1, 'Gudang', 0)
  },
  stall(b, B, rng, D, level) {
    const r = rectOf(B)
    const roof = style(TEX.ZINC, [0.6, 0.5, 0.44], 0, 0.5, 2)
    for (const z of [r[3] - 0.4, r[1] + 0.4]) for (let i = 0; i < 4; i++) b.cyl((i / 3 - 0.5) * (B.w - 1), 0, z, 0.12, 3.6, IRON, { sides: 6, caps: false })
    gable(b, r, 3.6, 1.8, roof, null, 0.8)
    b.box(r[0] + 0.2, 0, r[1] + 0.2, r[2] - 0.2, 0.05, r[3] - 0.2, style(TEX.PAVING, [0.8, 0.78, 0.75], 0, 0.4, 2), 4)
    for (const z of [-1.4, 1.8]) {
      b.box(r[0] + 1.6, 0.8, z - 0.6, r[2] - 1.6, 0.9, z + 0.6, style(TEX.WOOD, [0.8, 0.7, 0.6]), 4, true)
      for (let x = r[0] + 1.8; x < r[2] - 1.8; x += 2.2) b.box(x, 0, z - 0.5, x + 0.1, 0.8, z + 0.5, style(TEX.WOOD, [0.6, 0.5, 0.42]))
      if (level < 2) for (let x = r[0] + 1.9; x < r[2] - 2.6; x += rng.range(0.7, 1.1)) goods(b, x, 0.9, z + rng.range(-0.3, 0.1), rng)
      awning(b, r[0] + 1.4, r[2] - 1.4, z - 0.2, 2.9, 1.8, style(TEX.PLATE, rng.pick(CLOTH), 0, 0.15, 2))
    }
  },
  mosque(b, B, rng, D, level) {
    const r = [-5, -6, 5, 4]
    const green = style(TEX.PAINT, [0.08, 0.36, 0.2], 0, 0.6, 3)
    walls(b, r, 0, 5.4, TEX.COLONIAL, [0.97, 0.97, 0.92], { kv: 5.4, seg: 4 })
    band(b, r, 5.2, 5.7, 0.4, style(TEX.PLASTER, [0.98, 0.98, 0.95], 0, 0.3))
    b.cyl(0, 5.7, -1, 3, 6.8, PALE, { sides: 14, caps: false })
    const y = dome(b, 0, 6.8, -1, 3.1, green, { h: 3.4, sides: 14 })
    b.cyl(0, y - 0.1, -1, 0.05, y + 1.3, style(TEX.PIPE, [0.9, 0.75, 0.3], 0, 0.9, 1), { sides: 5 })
    b.box(5.4 - 0.7, 0, 4.5, 6.1, 11.5, 5.9, style(TEX.PLASTER, [0.97, 0.97, 0.92], 0, 0.3), 4)
    b.box(4.4, 11.5, 4.2, 6.4, 11.8, 6.2, green, 4, true)
    b.box(4.9, 11.8, 4.7, 5.9, 13.6, 5.7, PALE)
    dome(b, 5.4, 13.6, 5.2, 0.8, green, { h: 1.2, sides: 9, rows: 3 })
    if (level < 2) for (const k of [-1, 1]) b.at(5.4, 12.6, 5.2 + k * 0.6, { rx: (k * Math.PI) / 2 }, () => b.cyl(0, 0, 0, 0.08, 0.5, style(TEX.PLATE, [0.7, 0.7, 0.68]), { sides: 8, r1: 0.26 }))
  },
  kantor: (b, B, rng, D, level) => draw.gov(b, { ...B, h: 7.2 }, rng, D, level),
  hotel(b, B, rng, D, level) {
    const r = rectOf(B)
    const [x0, z0, x1, z1] = r
    walls(b, r, 0, 9, TEX.OFFICE, WHITE, { seed: rng.next(), kv: 9 })
    band(b, r, 8.6, 9.4, 0.4)
    lid(b, r, 9.4)
    const q = [x0 + 2, z0 + 1, x1 - 2, z1 - 3]
    walls(b, q, 9.4, 48, TEX.RUKO, [0.94, 0.9, 0.82], { tile: 9, unit: 4.5, seed: rng.next(), seg: 8 })
    if (level < 2) for (let y = 12.4; y < 47; y += 3) b.box(q[0], y - 0.12, q[3], q[2], y, q[3] + 0.9, TRIM, 9, true)
    flatRoof(b, q, 48, rng, level)
    b.box(-6, 4.4, z1, 6, 4.9, z1 + 5, PALE, 5, true)
    for (const x of [-5.4, 5.4]) b.box(x - 0.4, 0, z1 + 4, x + 0.4, 4.4, z1 + 4.8, PALE, 3)
    board(b, -8, 8, 44, 46.4, q[3] + 1.05, B.name ?? 'Hotel Sudirman', 0.9)
  },
  lot(b, B, rng, D, level) {
    const plan = fit(B)
    for (const o of plan.items) MACHINES[o.t]?.(b, o, D, createRng(o.s), level)
    if (plan.t === 'yard' && level < 2) for (let i = 0; i < 5; i++) b.at(rng.range(-1, 1) * (B.w / 2 - 1), 0.05, rng.range(-1, 1) * (B.d / 2 - 1), { ry: rng.next() * 3 }, () => b.cube(0, 0, 0, rng.range(0.2, 0.6), 0.1, 0.3, style(rng.pick([TEX.RUST, TEX.CONCRETE, TEX.WOOD]), [0.44, 0.4, 0.36])))
  },
  halte(b, B, rng, D, level) {
    const [w, d] = [B.w / 2, B.d / 2]
    const blue = style(TEX.PAINT, [0.04, 0.12, 0.34], 0, 0.7, 3)
    b.box(-w, -0.12, -d + 0.05, w, 0.02, d - 0.05, style(TEX.PAVING, [0.9, 0.88, 0.85], 0, 0.4, 2), 4)
    for (const x of [-8.6, 8.6]) b.box(x - 0.9, 0, -1.1, x + 0.9, 3.4, 1.1, style(TEX.PLATE, [0.72, 0.74, 0.76], 0, 0.6), 3)
    for (const z of [-1.2, 1.2]) {
      b.box(-7.7, 0, z - 0.05, 7.7, 0.35, z + 0.05, blue, 4)
      b.box(-7.7, 0.35, z - 0.03, 7.7, 1.3, z + 0.03, style(TEX.PAINT, [0.1, 0.16, 0.18], 0, 1, 4), 4)
      for (let x = -7.7; x <= 7.8; x += 2.2) b.box(x - 0.05, 0, z - 0.06, x + 0.05, 3.4, z + 0.06, IRON)
    }
    for (let i = 0; i < 6; i++) {
      const [a, c] = [((i / 6) * 2 - 1) * Math.PI * 0.32, (((i + 1) / 6) * 2 - 1) * Math.PI * 0.32]
      const at = (t) => [Math.sin(t) * 2.1, 3.1 + Math.cos(t) * 1.05]
      const [[z0, y0], [z1, y1]] = [at(a), at(c)]
      b.sheet([[-w, y1, z1], [w, y1, z1], [w, y0, z0], [-w, y0, z0]], style(TEX.PLATE, [0.82, 0.84, 0.86], 0, 0.7, 3))
    }
    board(b, -3, 3, 2.7, 3.3, 1.32, 'Halte Bus Kota', 0.7)
    board(b, -3, 3, 2.7, 3.3, -1.22, 'Halte Bus Kota', 0.7, SIDE.NORTH)
    if (level < 2) for (const x of [-4, 0, 4]) b.box(x - 1, 0.42, -0.2, x + 1, 0.48, 0.2, style(TEX.PIPE, [0.6, 0.6, 0.62], 0, 0.8, 1), Infinity, true)
  },
  krl(b, B, rng, D, level) {
    const [w, h] = [B.w / 2 - 0.1, 3.7]
    const skin = style(TEX.PLATE, [0.7, 0.71, 0.72], 0, 0.8, 3)
    b.at(0, B.y, 0, {}, () => {
      b.box(-w, 0.75, -1.45, w, h, 1.45, skin, 4, true)
      b.box(-w + 0.1, h, -1.1, w - 0.1, h + 0.22, 1.1, style(TEX.PLATE, [0.5, 0.5, 0.5]), 5)
      for (const z of [-1.46, 1.46]) {
        b.box(-w, 1.05, z - 0.02, w, 1.3, z + 0.02, style(TEX.PLATE, [0.7, 0.05, 0.04], 0, 0.6), 6, true)
        b.box(-w, 3.2, z - 0.02, w, 3.4, z + 0.02, style(TEX.PLATE, [0.85, 0.6, 0.05], 0, 0.6), 6, true)
        b.box(-w + 1, 1.9, z - 0.015, w - 1, 2.8, z + 0.015, style(TEX.PAINT, [0.03, 0.04, 0.05], 0, 1, 4), 6, true)
        if (level < 2) for (const x of [-7, -2.4, 2.4, 7]) {
          b.box(x - 0.75, 0.85, z - 0.04, x + 0.75, 2.95, z + 0.04, style(TEX.PLATE, [0.55, 0.56, 0.58], 0, 0.8), Infinity, true)
          b.box(x - 0.55, 1.8, z - 0.05, x + 0.55, 2.75, z + 0.05, style(TEX.PAINT, [0.03, 0.04, 0.05], 0, 1, 4), Infinity, true)
        }
      }
      if (B.end) {
        const x = B.end * (w + 0.02)
        b.box(x - 0.03, 0.8, -1.4, x + 0.03, 1.9, 1.4, style(TEX.PLATE, [0.7, 0.05, 0.04], 0, 0.6), Infinity, true)
        b.box(x - 0.04, 2, -1.2, x + 0.04, 3.2, 1.2, style(TEX.PAINT, [0.03, 0.04, 0.05], 0, 1, 4), Infinity, true)
      }
      for (const x of [-6.6, 6.6]) {
        b.box(x - 1.5, 0.2, -1.1, x + 1.5, 0.75, 1.1, style(TEX.RUBBER, [0.2, 0.2, 0.2]), Infinity, true)
        if (level < 2) for (const k of [-0.9, 0.9]) for (const z of [-0.6, 0.5]) b.at(x + k, 0.42, z, { rx: Math.PI / 2 }, () => b.cyl(0, 0, 0, 0.42, 0.12, style(TEX.PIPE, [0.4, 0.38, 0.36], 0, 0.8, 1), { sides: 10 }))
      }
    })
  },
}

// two storeys of columns in front of an entrance
export function portico(b, half, z, deep, h, n, s = PALE, r = 0.26) {
  for (let i = 0; i < n; i++) column(b, (i / (n - 1) - 0.5) * 2 * (half - 0.4), z + deep - 0.4, 0.3, h, r, s)
  b.box(-half, 0, z, half, 0.3, z + deep, PALE, 4)
  b.box(-half - 0.6, 0, z, half + 0.6, 0.15, z + deep + 0.6, PALE, 4)
  b.box(-half - 0.2, h, z, half + 0.2, h + 0.6, z + deep + 0.2, s, 4, true)
}

function fences(b, B, rng, level, tint) {
  const z = B.d / 2 + B.yard
  if (!B.yard) return
  const wall = style(TEX.PLASTER, tint, 0, 0.3)
  const iron = style(TEX.PIPE, rng.pick([[0.12, 0.12, 0.13], [0.1, 0.24, 0.16], [0.4, 0.3, 0.1]]), 0, 0.5, 1)
  const low = B.t === 'villa' ? 1.1 : 0.55
  for (const [a, c] of [[-B.w / 2, -1.5], [1.5, B.w / 2]]) {
    b.box(a, 0, z - 0.09, c, low, z + 0.09, wall, 3)
    b.box(a, 1.42, z - 0.03, c, 1.48, z + 0.03, iron, 4, true)
    if (level < 2) for (let x = a + 0.1; x < c; x += level ? 0.5 : 0.17) b.box(x, low, z - 0.012, x + 0.025, 1.55, z + 0.012, iron)
  }
  for (const x of [-1.5, 1.5]) b.box(x - 0.18, 0, z - 0.18, x + 0.18, 1.8, z + 0.18, wall)
  if (level === 2) return
  if (B.t === 'villa') b.blob(-B.w / 4 - 0.6, 0.8, z - 0.8, 1.6, 0.8, style(TEX.LEAF, [0.7, 0.9, 0.6], 0, 0.2, 1.6), rng)
  for (let i = rng.int(1, 3); i > 0; i--) pot(b, rng.range(-B.w / 2 + 0.6, -1.8), z - 0.6, rng)
}
export function pot(b, x, z, rng) {
  b.cyl(x, 0, z, 0.16, 0.36, style(TEX.MARBLE, [0.6, 0.3, 0.2], 0, 0.3, 1), { sides: 7, r1: 0.22 })
  b.blob(x, 0.72, z, 0.34, 0.4, style(TEX.LEAF, [0.6 + rng.next() * 0.3, 0.9, 0.55], 0, 0.2, 1), rng, 0.35, 6, 3)
}
function laundry(b, x0, x1, y, z, rng) {
  b.rod([x0, y, z], [x1, y, z], 0.012, IRON, 3)
  for (let x = x0 + 0.1; x < x1 - 0.5; x += rng.range(0.5, 0.8)) {
    const [w, h] = [rng.range(0.3, 0.5), rng.range(0.4, 0.8)]
    b.sheet([[x, y - h, z + 0.03], [x + w, y - h, z + 0.03], [x + w, y, z], [x, y, z]], style(TEX.PLATE, rng.pick([[0.8, 0.8, 0.78], [0.1, 0.2, 0.45], [0.6, 0.1, 0.12], [0.75, 0.6, 0.2], [0.2, 0.2, 0.22], [0.5, 0.65, 0.7]]), 0, 0.1, 2))
  }
}
function goods(b, x, y, z, rng) {
  if (rng.chance(0.5)) b.box(x, y, z, x + 0.6, y + rng.range(0.15, 0.35), z + 0.4, style(TEX.WOOD, [0.8, 0.66, 0.5], 0, 0.2, 1))
  else b.blob(x + 0.3, y + 0.1, z + 0.2, 0.26, 0.16, style(TEX.PAINT, rng.pick([[0.6, 0.1, 0.05], [0.7, 0.45, 0.05], [0.15, 0.4, 0.1], [0.75, 0.65, 0.2]]), 0, 0.4, 1), rng, 0.2, 6, 3)
}
function billboard(b, x, y, z, w, h, rng) {
  for (const k of [-0.35, 0.35]) b.box(x + k * w - 0.12, y, z - 0.12, x + k * w + 0.12, y + 2.2, z + 0.12, IRON)
  b.box(x - w / 2 - 0.1, y + 2, z - 0.15, x + w / 2 + 0.1, y + 2.2 + h, z + 0.15, style(TEX.PLATE, [0.3, 0.3, 0.3]), Infinity, true)
  for (const [f, o] of [[SIDE.SOUTH, 0.165], [SIDE.NORTH, -0.165]]) b.picture(f, x - w / 2, y + 2.1, z + Math.min(0, o), x + w / 2, y + 2.1 + h, z + Math.max(0, o), style(TEX.BOARD, WHITE, 0.12, 0.3), BOARDS, rng.int(0, 7))
}

// inside of a shop that can be entered
function room(b, B, rng, level) {
  const { x0, x1, z0, z1 } = shopOf(B)
  const wall = style(TEX.PLASTER, [0.8, 0.82, 0.74], 0, 0.3, 6)
  const tiles = style(TEX.MARBLE, [0.78, 0.76, 0.72], 0, 0.6, 1.6)
  const [a, c] = [x0 + 0.3, x1 - 0.3]
  b.face([x0, 0.015, z1 + 0.3], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0 + 0.3, tiles, 2)
  b.poly([[a, 3.88, z0], [c, 3.88, z0], [c, 3.88, z1], [a, 3.88, z1]], style(TEX.PANEL, [0.72, 0.72, 0.7]), [0, -1, 0])
  b.side(SIDE.EAST, a - 1, 0, z0, a, 3.9, z1, wall, 2)
  b.side(SIDE.WEST, c, 0, z0, c + 1, 3.9, z1, wall, 2)
  b.side(SIDE.SOUTH, a, 0, z0 - 1, c, 3.9, z0, wall, 2)
  for (const [p, q] of [[x0, a], [c, x1]]) b.box(p, 0, z1, q, 3.9, z1 + 0.3, wall, 3)
  b.box(x0, 3.3, z1 + 0.02, x1, G, z1 + 0.3, style(TEX.CONCRETE, [0.75, 0.73, 0.7]), 3, true)
  if (B.shop === 2) {
    const mid = (x0 + x1) / 2
    for (const [p, q] of [[a, mid - 1.5], [mid + 1.5, c]]) b.box(p, 0, z1, q, 3.35, z1 + 0.3, wall, 2)
  } else {
    // roller doors half open
    for (const [p, q] of [[a, (a + c) / 2 - 0.1], [(a + c) / 2 + 0.1, c]]) b.box(p, 3.35 - rng.range(0.3, 1), z1 + 0.1, q, 3.35, z1 + 0.2, style(TEX.CONTAINER, [0.62, 0.64, 0.66], 0, 0.5, 1.6), 2, true)
    b.box((a + c) / 2 - 0.1, 0, z1 + 0.05, (a + c) / 2 + 0.1, 3.4, z1 + 0.25, wall)
  }
  if (level === 2) return
  b.box(c - 1.1, 0, z0 + 3, c - 0.4, 1, z1 - 3.4, style(TEX.WOOD, [0.75, 0.62, 0.5]), 2)
  for (const y of [0.5, 1.1, 1.7, 2.3]) {
    b.box(a, y, z0 + 2.4, a + 0.5, y + 0.04, z1 - 3, IRON, 3, true)
    if (level) continue
    for (let z = z0 + 2.6; z < z1 - 3.4; z += rng.range(0.4, 0.9)) b.box(a + 0.08, y + 0.04, z, a + 0.4, y + rng.range(0.2, 0.42), z + 0.3, style(rng.pick([TEX.PLATE, TEX.PAINT]), rng.pick(CONTAINER_COLORS), 0, 0.3, 1))
  }
}

export function container(b, w, h, d, c) {
  const n = Math.max(1, Math.round(h / 2.6))
  for (let i = 0; i < n; i++) {
    const y = i * 2.6
    const s = style(TEX.CONTAINER, shade(c, 1 - i * 0.18), 0, 0.45, 2.4)
    const o = i ? 0.1 : 0
    b.box(-w + o, y + 0.1, -d, w + o, y + 2.5, d, s, 2, i > 0)
    const edge = style(TEX.PIPE, shade(c, 0.7), 0, 0.5)
    for (const x of [-w + o, w + o - 0.16]) for (const z of [-d - 0.03, d - 0.13]) b.box(x, y, z, x + 0.16, y + 2.6, z + 0.16, edge)
    for (const e of [0, 2.44]) b.box(-w + o, y + e, -d - 0.03, w + o, y + e + 0.16, d + 0.03, edge)
  }
}

// machines on the empty lots, each around its own centre
const MACHINES = {
  container: (b, o, D, rng) => b.at(o.x, 0, o.z, {}, () => container(b, o.hx, o.h, o.hz, rng.pick(CONTAINER_COLORS))),
  car: (b, o, D, rng) => b.at(o.x, 0, o.z, { ry: o.yaw }, () => drawCar(b, rng.pick(['sedan', 'wreck', 'van', 'angkot']), rng.pick([[0.62, 0.63, 0.64], [0.05, 0.05, 0.055], [0.32, 0.06, 0.05], [0.07, 0.12, 0.22]]))),
  billboard: (b, o, D, rng) => billboard(b, o.x, 0, o.z, 8, 4.4, rng),
  rubble: (b, o, D, rng) => rubble(b, o.x, o.z, rng),
  turbine(b, o, D) {
    const [r, len] = [2.3, o.hx * 2 - 1]
    const cy = r + 0.7
    b.at(o.x, 0, o.z, {}, () => {
      b.box(-o.hx, 0, -2.5, o.hx, 0.9, 2.5, style(TEX.CONCRETE, DARK), 2)
      b.box(-o.hx - 0.05, 0.62, -2.55, o.hx + 0.05, 0.8, 2.55, style(TEX.HAZARD))
      b.at(-len / 2, cy, 0, { rz: -Math.PI / 2 }, () => {
        b.cyl(0, 0.02, 0, r * 0.86, len, style(TEX.PANEL, shade(D.wall, 1.15), 0, 0.8), { sides: 18, rows: 5 })
        for (let i = 0; i < 5; i++) b.cyl(0, 0.2 + (i * (len - 0.8)) / 4, 0, r, 0.62 + (i * (len - 0.8)) / 4, style(TEX.RUST, D.wall, 0, 0.5), { sides: 18 })
        for (let i = 0; i < 4; i++) b.cyl(0, 0.85 + (i * (len - 0.8)) / 4, 0, r * 0.875, 1.01 + (i * (len - 0.8)) / 4, style(TEX.PLATE, D.accent, 2.4), { sides: 18, caps: false })
        b.cyl(0, len, 0, r * 0.7, len + 0.5, style(TEX.TECH, [0.5, 0.48, 0.46]), { sides: 14, r1: r * 0.4 })
      })
      for (const x of [-len * 0.36, len * 0.36]) b.cyl(x, cy + r * 0.8, 0, 0.42, cy + r + 4, style(TEX.PIPE, [0.75, 0.42, 0.28], 0, 0.7), { sides: 9, rows: 3 })
    })
  },
  pipes(b, o, D, rng) {
    const colors = [[0.8, 0.42, 0.26], [0.55, 0.6, 0.62], [0.7, 0.62, 0.3], shade(D.accent, 0.6)]
    b.box(o.x - 1.3, 0, o.z - 1.3, o.x + 1.3, 0.35, o.z + 1.3, style(TEX.CONCRETE, DARK), 1.5)
    for (const [x, z, r] of [[-0.55, -0.55, 0.52], [0.6, -0.3, 0.34], [-0.2, 0.6, 0.42]]) {
      b.cyl(o.x + x, 0.35, o.z + z, r, o.h, style(TEX.PIPE, rng.pick(colors), 0, 0.75), { sides: 10, rows: 4 })
      for (const y of [1.2, 3.8, 6.8]) b.cyl(o.x + x, y, o.z + z, r + 0.09, y + 0.2, style(TEX.RUST, [0.6, 0.5, 0.45]), { sides: 10 })
    }
  },
  tank(b, o, D) {
    const [r, body] = [o.hx - 0.05, o.hot ? [0.72, 0.5, 0.4] : shade(D.wall, 1.2)]
    const [x, z, h] = [o.x, o.z, o.h]
    b.cyl(x, 0, z, r + 0.12, 0.7, style(TEX.CONCRETE, DARK), { sides: 18 })
    b.cyl(x, 0.7, z, r, h - 0.9, style(TEX.PANEL, body, 0, 0.7), { sides: 18, rows: 3, caps: false })
    b.cyl(x, h - 0.9, z, r, h, style(TEX.RUST, body, 0, 0.5), { sides: 18, r1: r * 0.55 })
    for (const y of [2.2, h - 1.3]) b.cyl(x, y, z, r + 0.07, y + 0.25, style(TEX.PIPE, shade(body, 0.6)), { sides: 18 })
    b.cyl(x, 1.1, z, r + 0.03, 1.35, style(TEX.PLATE, o.hot ? [1, 0.36, 0.08] : D.accent, o.hot ? 3.4 : 1.6), { sides: 18, caps: false })
    b.cyl(x + r * 0.5, h - 0.6, z, 0.3, h + 3, style(TEX.PIPE, [0.55, 0.55, 0.55], 0, 0.7), { sides: 8, rows: 2 })
  },
  shelf(b, o, D, rng, level) {
    const [x0, z0, x1, z1] = [o.x - o.hx, o.z - o.hz, o.x + o.hx, o.z + o.hz]
    const post = style(TEX.PIPE, [0.9, 0.42, 0.1], 0, 0.5)
    for (let x = x0; x <= x1; x += 3) for (const z of [z0, z1 - 0.12]) b.box(x, 0, z, x + 0.12, o.h, z + 0.12, post)
    for (const y of [0.25, 1.9, 3.5]) {
      b.box(x0, y, z0, x1, y + 0.12, z1, style(TEX.GRATE, [0.6, 0.6, 0.62]), 3, true)
      if (level === 2) continue
      for (let x = x0 + 0.3; x < x1 - 1; x += rng.range(1.1, 1.7)) if (rng.chance(0.75)) b.box(x, y + 0.12, z0 + 0.15, x + rng.range(0.7, 1), y + 0.12 + rng.range(0.5, 1.2), z1 - 0.15, style(rng.pick([TEX.CONTAINER, TEX.TECH, TEX.PLATE]), rng.pick(CONTAINER_COLORS), 0, 0.3, 1.5))
    }
  },
  conveyor(b, o, D, rng) {
    const [x0, z0, x1, z1] = [o.x - o.hx, o.z - o.hz, o.x + o.hx, o.z + o.hz]
    b.box(x0, 0.55, z0, x1, 0.8, z1, style(TEX.RUBBER, [0.35, 0.35, 0.36]), 2, true)
    for (const z of [z0 - 0.08, z1]) b.box(x0, 0.45, z, x1, 0.92, z + 0.08, style(TEX.HAZARD))
    for (let x = x0 + 0.4; x < x1; x += 2.6) b.box(x, 0, z0 + 0.1, x + 0.25, 0.55, z1 - 0.1, style(TEX.PIPE, DARK))
    for (let x = x0 + 0.6; x < x1 - 1; x += rng.range(2, 3.2)) b.box(x, 0.8, z0 + 0.4, x + 0.9, 1.25 + rng.next() * 0.4, z1 - 0.4, style(TEX.TECH, [0.8, 0.8, 0.82]))
  },
  armbase(b, o) {
    b.cyl(o.x, 0, o.z, 1.25, 0.3, style(TEX.HAZARD), { sides: 14 })
    b.cyl(o.x, 0.3, o.z, 0.9, 1.2, style(TEX.PLATE, [1, 0.55, 0.1], 0, 0.6), { sides: 12, r1: 0.65 })
  },
  chiller(b, o, D) {
    const [x0, z0, x1, z1] = [o.x - o.hx, o.z - o.hz, o.x + o.hx, o.z + o.hz]
    b.box(x0, 0, z0, x1, o.h, z1, style(TEX.TECH, shade(D.wall, 1.1), 0, 0.5), 1.8)
    b.box(x0 - 0.04, 0.5, z0 + 0.2, x1 + 0.04, 0.62, z1 - 0.2, style(TEX.PLATE, D.accent, 4))
    for (let z = z0 + 1.5; z < z1 - 0.8; z += 3) {
      b.cyl(o.x, o.h, z, 1.1, o.h + 0.5, style(TEX.PIPE, DARK), { sides: 14 })
      b.cyl(o.x, o.h + 0.5, z, 0.95, o.h + 0.52, style(TEX.GRATE, [0.4, 0.4, 0.4]), { sides: 14 })
    }
  },
}
export function rubble(b, x, z, rng, n = 9) {
  for (let i = 0; i < n; i++) {
    const w = rng.range(0.4, 1.3)
    b.at(x + rng.range(-0.9, 0.9), rng.range(0.05, 0.4), z + rng.range(-0.9, 0.9), { ry: rng.next() * 3, rx: rng.range(-0.4, 0.4), rz: rng.range(-0.4, 0.4) }, () => b.cube(0, 0, 0, w, rng.range(0.15, 0.55), w * rng.range(0.4, 1), i % 3 ? style(TEX.CONCRETE, [0.42, 0.4, 0.38], 0, 0.2) : style(TEX.PLASTER, [0.6, 0.4, 0.32], 0, 0.2)))
  }
}

export const has = (t) => t in draw
export function drawLot(b, B, x, z, district, level) {
  b.at(B.x - x, 0, B.z - z, { ry: B.yaw }, () => draw[B.t](b, B, createRng(hash(B.seed, 31)), DISTRICTS[district], level))
}

// the same lot as a few faces, for the city beyond the loaded streets
export function farLot(b, B) {
  const r = rectOf(B)
  const rng = createRng(hash(B.seed, 31))
  b.at(B.x, 0, B.z, { ry: B.yaw }, () => {
    if (B.t === 'shack' || B.t === 'house' || B.t === 'villa') {
      const tint = B.t === 'villa' ? [0.95, 0.92, 0.84] : rng.pick(PLASTERS)
      walls(b, r, 0, B.h, B.t === 'villa' ? TEX.COLONIAL : TEX.HOUSE, tint, { kv: 6.6, seg: Infinity, ov: B.t === 'shack' ? 0 : 3.3 })
      const roof = B.t === 'shack' && B.seed % 2 ? style(TEX.ZINC, [0.6, 0.54, 0.5], 0, 0.4, 2) : style(TEX.TILES, rng.pick(ROOFS), 0, 0.3, 2.4)
      const [x0, z0, x1, z1] = grown(r, 0.4)
      const t = B.h + B.d * 0.24
      b.slope([[x0, B.h, z1], [x1, B.h, z1], [x1, t, 0], [x0, t, 0]], roof)
      b.slope([[x1, B.h, z0], [x0, B.h, z0], [x0, t, 0], [x1, t, 0]], roof)
      for (const [x, k] of [[r[0], -1], [r[2], 1]]) b.poly([[x, B.h, r[3]], [x, B.h, r[1]], [x, t, 0]], style(TEX.PLASTER, tint), [k, 0, 0])
      return
    }
    if (B.t === 'lot') {
      for (const o of fit(B).items) if (o.h > 3) b.box(o.x - o.hx, 0, o.z - o.hz, o.x + o.hx, o.h, o.z + o.hz, style(TEX.PANEL, [0.6, 0.56, 0.5]))
      return
    }
    const box = (q, y0, y1, tex, tint, more) => {
      walls(b, q, y0, y1, tex, tint, { seg: Infinity, ...more })
      lid({ side: (i, ...a) => b.side(i, ...a.slice(0, 7)) }, q, y1)
    }
    if (B.t === 'tower') {
      const look = rng.weighted({ OFFICE: 6, GRID: 4 })
      const tint = rng.pick([[0.9, 0.9, 0.88], [0.86, 0.82, 0.74], [0.75, 0.77, 0.8]])
      box(r, 0, G + STOREY, TEX.GRID, tint)
      box(grown(r, -3), G + STOREY, B.h, TEX[look], tint, { seed: rng.next() })
      return
    }
    if (B.t === 'ruko') return box(r, 0, B.h, TEX.RUKO, PLASTERS[B.seed % PLASTERS.length], { tile: 9, unit: 4.5, seed: rng.next() })
    if (B.t === 'slab' || B.t === 'hotel') {
      const look = B.t === 'hotel' ? 'RUKO' : rng.weighted({ OFFICE: 4, GRID: 4, RUKO: 2, COLONIAL: 1 })
      return box(r, 0, B.h || 48, TEX[look], rng.pick(PLASTERS), { tile: look === 'RUKO' ? 9 : 6, unit: look === 'RUKO' ? 4.5 : 3, seed: rng.next() })
    }
    if (B.t === 'depot') return box(r, 0, B.h + 1, TEX.ZINC, [0.6, 0.64, 0.66], { unit: 2, tile: 2, kv: 2 })
    if (B.t === 'gov' || B.t === 'kantor') {
      const h = B.h || 7.2
      walls(b, r, 0, h, TEX.COLONIAL, [0.96, 0.95, 0.9], { kv: 6.6, seg: Infinity })
      return hip(b, r, h, B.d * 0.32, style(TEX.TILES, [0.66, 0.27, 0.17], 0, 0.3, 2.4), 1.2)
    }
    if (B.t === 'mosque') {
      box([-5, -6, 5, 4], 0, 5.6, TEX.COLONIAL, [0.97, 0.97, 0.92], { kv: 5.4 })
      dome(b, 0, 5.6, -1, 3.1, style(TEX.PAINT, [0.08, 0.36, 0.2], 0, 0.6, 3), { h: 4, sides: 8, rows: 2 })
      return b.box(4.7, 0, 4.5, 6.1, 14, 5.9, PALE)
    }
    if (B.t === 'krl') return b.box(-B.w / 2, B.y + 0.7, -1.45, B.w / 2, B.y + 3.8, 1.45, style(TEX.PLATE, [0.66, 0.6, 0.58], 0, 0.8, 3))
    if (B.t === 'stall' || B.t === 'halte') return b.box(r[0], 3.4, r[1], r[2], 4.2, r[3], style(TEX.ZINC, [0.6, 0.6, 0.6]), Infinity, true)
  })
}
