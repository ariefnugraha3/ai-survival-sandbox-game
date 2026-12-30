import { createRng } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { BOARDS, GeoBuilder, LIGHT_RANGE, SIDE, SIGNS, TEX, FACADE, shade, style } from '../procedural/GeoBuilder.js'
import { drawCar } from '../procedural/vehicles.js'
import { CELL, CHUNK as N, CHUNK_M, CURB, GROUND_FLOOR as G, ROAD0, ROAD1, STOREY, WORLD, isHome, onRoad } from './grid.js'

const WHITE = [1, 1, 1]
const DARK = [0.34, 0.35, 0.37]
const CONTAINER_COLORS = [[0.52, 0.16, 0.11], [0.12, 0.25, 0.38], [0.55, 0.38, 0.1], [0.22, 0.32, 0.24], [0.48, 0.48, 0.47], [0.32, 0.2, 0.16]]
const BULK = 3
const STREET = 4
const BRICKS = [[0.58, 0.32, 0.25], [0.46, 0.29, 0.24], [0.72, 0.52, 0.38], [0.5, 0.42, 0.37], [0.78, 0.66, 0.5], [0.4, 0.27, 0.24], [0.62, 0.42, 0.33]]
const STONES = [[0.92, 0.9, 0.88], [0.78, 0.78, 0.8], [0.95, 0.88, 0.76], [0.66, 0.66, 0.68]]
const TRIMS = [[0.62, 0.59, 0.54], [0.42, 0.4, 0.38], [0.74, 0.7, 0.62], [0.24, 0.26, 0.25]]
const CLOTH = [[0.36, 0.08, 0.07], [0.08, 0.2, 0.14], [0.1, 0.14, 0.26], [0.5, 0.42, 0.28], [0.18, 0.18, 0.19]]
const IRON = style(TEX.PIPE, [0.2, 0.2, 0.21], 0, 0.5, 1)
const RAILING = style(TEX.PIPE, [0.14, 0.14, 0.15], 0, 0.4, 1)
const OUT = { [SIDE.EAST]: [1, 0], [SIDE.WEST]: [-1, 0], [SIDE.SOUTH]: [0, 1], [SIDE.NORTH]: [0, -1] }
const SIDES = [SIDE.EAST, SIDE.WEST, SIDE.SOUTH, SIDE.NORTH]

// first thing drawn from a building's random stream, so the far copy gets the same clothes
function lookOf(rng, h, D) {
  const kind = rng.next()
  const seed = rng.next()
  const pick = rng.next()
  const trim = TRIMS[Math.floor(rng.next() * TRIMS.length)]
  const wall = h > 26 ? (kind < 0.45 ? TEX.OFFICE : TEX.STONE) : D === DISTRICTS[2] || D === DISTRICTS[1] ? (kind < 0.4 ? TEX.FACTORY : kind < 0.82 ? TEX.TENEMENT : TEX.STONE) : kind < 0.62 ? TEX.TENEMENT : kind < 0.84 ? TEX.STONE : TEX.OFFICE
  const tones = wall === TEX.STONE || wall === TEX.OFFICE ? STONES : BRICKS
  return { wall, seed, trim, tint: tones[Math.floor(pick * tones.length)] }
}
const facade = (look, base) => style(look.wall, look.tint, 0, 0.4, 6, { ov: -base, m: look.seed })

// a point on one side of a box: along runs left to right, off sticks out of the wall
function onSide(i, [x0, z0, x1, z1], along, off) {
  if (i === SIDE.EAST) return [x1 + off, z1 - along]
  if (i === SIDE.WEST) return [x0 - off, z0 + along]
  if (i === SIDE.SOUTH) return [x0 + along, z1 + off]
  return [x1 - along, z0 - off]
}
// box attached to a side of the building
function fixture(b, i, r, a0, a1, y0, y1, d0, d1, s, seg) {
  const [ax, az] = onSide(i, r, a0, d0)
  const [bx, bz] = onSide(i, r, a1, d1)
  b.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), s, seg, true)
}

function fireEscape(b, i, r, at, floors) {
  const deck = style(TEX.GRATE, [0.3, 0.3, 0.31], 0, 0.3, 1)
  for (let f = 0; f < floors; f++) {
    const y = G + f * STOREY + 0.62
    fixture(b, i, r, at, at + 2.7, y - 0.06, y, 0.02, 0.95, deck)
    fixture(b, i, r, at, at + 2.7, y + 0.86, y + 0.9, 0.91, 0.95, RAILING)
    fixture(b, i, r, at, at + 2.7, y + 0.42, y + 0.45, 0.92, 0.95, RAILING)
    for (const a of [0, 0.88, 1.78, 2.66]) fixture(b, i, r, at + a, at + a + 0.04, y, y + 0.9, 0.91, 0.95, RAILING)
    for (const a of [0, 2.66]) fixture(b, i, r, at + a, at + a + 0.04, y + 0.86, y + 0.9, 0.02, 0.92, RAILING)
    if (f + 1 === floors) continue
    const [ax, az] = onSide(i, r, at + (f % 2 ? 2.4 : 0.3), 0.6)
    const [bx, bz] = onSide(i, r, at + (f % 2 ? 0.7 : 2), 0.6)
    const [ox, oz] = OUT[i]
    for (const o of [-0.2, 0.2]) b.rod([ax + ox * o, y, az + oz * o], [bx + ox * o, y + STOREY, bz + oz * o], 0.03, RAILING, 3)
    for (let k = 1; k < 8; k++) {
      const t = k / 8
      b.box(ax + (bx - ax) * t - 0.1 - Math.abs(ox) * 0.1, y + STOREY * t, az + (bz - az) * t - 0.1 - Math.abs(oz) * 0.1, ax + (bx - ax) * t + 0.1 + Math.abs(ox) * 0.1, y + STOREY * t + 0.03, az + (bz - az) * t + 0.1 + Math.abs(oz) * 0.1, RAILING, Infinity, true)
    }
  }
}

function rooftop(b, [x0, z0, x1, z1], y, look, rng, big) {
  const lip = style(TEX.CONCRETE, look.trim, 0, 0.3)
  const wall = style(TEX.BRICK, look.wall === TEX.STONE || look.wall === TEX.OFFICE ? [0.8, 0.8, 0.8] : look.tint, 0, 0.3)
  b.side(SIDE.TOP, x0, y, z0, x1, y, z1, style(TEX.ROOF, WHITE, 0, 0.5, 5), 4)
  for (const [a, c, d, e] of [[x0, z0, x1, z0 + 0.25], [x0, z1 - 0.25, x1, z1], [x0, z0 + 0.25, x0 + 0.25, z1 - 0.25], [x1 - 0.25, z0 + 0.25, x1, z1 - 0.25]]) {
    b.box(a, y - 0.01, c, d, y + 0.75, e, wall, 6)
    b.box(a - 0.05, y + 0.75, c - 0.05, d + 0.05, y + 0.85, e + 0.05, lip, 6)
  }
  if (!big) return
  const [w, d] = [x1 - x0, z1 - z0]
  const hut = [x0 + rng.range(1, w - 4.5), z0 + rng.range(1, d - 4)]
  b.box(hut[0], y, hut[1], hut[0] + 3, y + 2.5, hut[1] + 2.4, wall, 4)
  b.box(hut[0] - 0.1, y + 2.5, hut[1] - 0.1, hut[0] + 3.1, y + 2.65, hut[1] + 2.5, lip)
  for (let i = rng.int(1, 3); i > 0; i--) {
    const [x, z] = [rng.range(x0 + 1, x1 - 2.4), rng.range(z0 + 1, z1 - 2)]
    b.box(x, y + 0.2, z, x + 1.5, y + 1.3, z + 1.1, style(TEX.TECH, [0.62, 0.62, 0.6]), Infinity, true)
  }
  if (rng.chance(0.42)) waterTank(b, rng.range(x0 + 2, x1 - 2), y, rng.range(z0 + 2, z1 - 2), 2.6, 1.35)
  if (rng.chance(0.4)) {
    const [x, z] = [rng.range(x0 + 1, x1 - 1), rng.range(z0 + 1, z1 - 1)]
    b.cyl(x, y, z, 0.04, y + 4.4, IRON, { sides: 4, caps: false })
    for (const k of [2.6, 3.3, 4]) b.box(x - 0.6, y + k, z - 0.02, x + 0.6, y + k + 0.03, z + 0.02, IRON, Infinity, true)
  }
}

function waterTank(b, x, y, z, legs, r) {
  const o = r * 0.68
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box(x + i * o - 0.07, y, z + j * o - 0.07, x + i * o + 0.07, y + legs, z + j * o + 0.07, IRON)
  for (const s of [-1, 1]) {
    b.rod([x - o, y + 0.2, z + s * o], [x + o, y + legs - 0.2, z + s * o], 0.03, IRON, 3)
    b.rod([x + s * o, y + 0.2, z - o], [x + s * o, y + legs - 0.2, z + o], 0.03, IRON, 3)
  }
  b.box(x - r, y + legs, z - r, x + r, y + legs + 0.15, z + r, IRON, Infinity, true)
  b.cyl(x, y + legs + 0.15, z, r, y + legs + r * 2 + 0.2, style(TEX.WOOD, [0.62, 0.5, 0.42], 0, 0.2, 2.2), { sides: 14, rows: 2, caps: false })
  for (const k of [0.5, 1.3, 2.1]) b.cyl(x, y + legs + k, z, r + 0.03, y + legs + k + 0.06, IRON, { sides: 14, caps: false })
  b.cyl(x, y + legs + r * 2 + 0.2, z, r + 0.12, y + legs + r * 2 + 1.1, style(TEX.ROOF, [0.75, 0.72, 0.7], 0, 0.2, 2), { sides: 14, r1: 0.05 })
}

// a whole city house. shop lists the sides that face a street, from skips the ground floor
function house(b, r, h, D, rng, { shop = [], from = 0, escape = true, base = true } = {}) {
  const look = lookOf(rng, h, D)
  const [x0, z0, x1, z1] = r
  const trim = style(TEX.CONCRETE, look.trim, 0, 0.35)
  const brick = look.wall === TEX.STONE || look.wall === TEX.OFFICE ? [0.72, 0.7, 0.68] : look.tint
  const len = (i) => (i === SIDE.EAST || i === SIDE.WEST ? z1 - z0 : x1 - x0)
  if (base) {
    for (const i of SIDES) {
      if (shop.includes(i)) b.side(i, x0, 0, z0, x1, G, z1, style(TEX.SHOP, WHITE, 0, 0.4, 12, { kv: G, ou: rng.int(0, 3) * 6, m: rng.next() }), 3)
      else b.side(i, x0, 0, z0, x1, G, z1, rng.chance(0.3) ? style(TEX.GRAFFITI, brick, 0, 0.3, 6, { ou: rng.int(0, 1) * 3 }) : style(TEX.BRICK, brick, 0, 0.3), 3)
    }
  }
  if (h <= G + 0.1) return rooftop(b, r, h, look, rng, x1 - x0 > 8 && z1 - z0 > 8)
  const walls = facade(look, G)
  for (const i of SIDES) b.side(i, x0, G, z0, x1, h, z1, walls, h > 20 ? 6 : 4)
  const wide = Math.min(x1 - x0, z1 - z0) > 8
  b.box(x0 - 0.13, G - 0.14, z0 - 0.13, x1 + 0.13, G + 0.1, z1 + 0.13, trim, 6, true)
  b.box(x0 - 0.18, h - 0.85, z0 - 0.18, x1 + 0.18, h - 0.45, z1 + 0.18, trim, 6, true)
  b.box(x0 - 0.4, h - 0.45, z0 - 0.4, x1 + 0.4, h - 0.02, z1 + 0.4, trim, 6, true)
  if (h > 16) b.box(x0 - 0.12, G + STOREY * 2 - 0.1, z0 - 0.12, x1 + 0.12, G + STOREY * 2 + 0.08, z1 + 0.12, trim, 6, true)
  rooftop(b, r, h, look, rng, wide)

  const floors = Math.round((h - G) / STOREY)
  for (const i of shop) {
    const sign = rng.int(0, 15)
    const a = rng.pick([0.5, 5.9])
    const l = 5.4
    const [ax, az] = onSide(i, r, a, 0.02)
    const [bx, bz] = onSide(i, r, a + l, 0.2)
    const box = [Math.min(ax, bx), 3.16, Math.min(az, bz), Math.max(ax, bx), 4.02, Math.max(az, bz)]
    b.box(...box, style(TEX.PLATE, [0.12, 0.12, 0.13]), Infinity, true)
    b.picture(i, box[0] - (i === SIDE.WEST ? 0.012 : 0), 3.2, box[2] - (i === SIDE.NORTH ? 0.012 : 0), box[3] + (i === SIDE.EAST ? 0.012 : 0), 3.98, box[5] + (i === SIDE.SOUTH ? 0.012 : 0), style(TEX.SIGN, WHITE, rng.chance(0.45) ? 0.9 : 0, 0.4), SIGNS, sign)
    if (rng.chance(0.55)) {
      const cloth = style(TEX.PLATE, rng.pick(CLOTH), 0, 0.15, 2)
      const s = rng.pick([0.4, 6.4])
      const [p, q] = [onSide(i, r, s, 0.03), onSide(i, r, s + 5, 0.03)]
      const [u, w] = [onSide(i, r, s, 1), onSide(i, r, s + 5, 1)]
      b.poly([[p[0], 3.1, p[1]], [u[0], 2.66, u[1]], [w[0], 2.66, w[1]], [q[0], 3.1, q[1]]], cloth, [OUT[i][0] * 0.42, 0.9, OUT[i][1] * 0.42])
      b.poly([[p[0], 3.09, p[1]], [u[0], 2.65, u[1]], [w[0], 2.65, w[1]], [q[0], 3.09, q[1]]], { ...cloth, c: shade(cloth.c, 0.5) }, [-OUT[i][0] * 0.42, -0.9, -OUT[i][1] * 0.42])
      fixture(b, i, r, s, s + 5, 2.46, 2.66, 0.97, 1, cloth)
    }
    // upright neon next to the windows
    if (h > 12 && rng.chance(0.3)) {
      const [x, z] = onSide(i, r, rng.range(1, 11), 0.62)
      const y = G + 0.8
      const side = i === SIDE.EAST || i === SIDE.WEST ? [SIDE.NORTH, SIDE.SOUTH] : [SIDE.EAST, SIDE.WEST]
      const [hx, hz] = side[0] === SIDE.NORTH ? [0.55, 0.1] : [0.1, 0.55]
      b.box(x - hx, y, z - hz, x + hx, y + 3.4, z + hz, style(TEX.PLATE, [0.1, 0.1, 0.11]), Infinity, true)
      const tone = rng.pick([[1, 0.16, 0.1], [0.2, 0.75, 1], [1, 0.62, 0.14], [0.3, 1, 0.55]])
      for (const f of side) for (let k = 0; k < 4; k++) b.side(f, x - hx * 0.72 - (f === SIDE.WEST ? 0.05 : 0), y + 0.28 + k * 0.78, z - hz * 0.72 - (f === SIDE.NORTH ? 0.05 : 0), x + hx * 0.72 + (f === SIDE.EAST ? 0.05 : 0), y + 0.84 + k * 0.78, z + hz * 0.72 + (f === SIDE.SOUTH ? 0.05 : 0), style(TEX.PLATE, tone, 2.6, 0))
    }
  }
  if (escape && look.wall !== TEX.OFFICE && floors >= 2 && rng.chance(0.55)) {
    const i = shop.length ? rng.pick(shop) : rng.pick(SIDES.filter((k) => len(k) > 5))
    fireEscape(b, i, r, Math.floor(rng.range(0, len(i) / 3 - 0.01)) * 3 + 0.15, Math.min(floors, 5))
  }
  if (look.wall === TEX.TENEMENT || look.wall === TEX.FACTORY) {
    for (let k = rng.int(2, wide ? 7 : 3); k > 0; k--) {
      const i = rng.pick(SIDES)
      const slot = Math.floor(rng.next() * (len(i) / 3)) * 3 + rng.pick([0.52, 1.76])
      const y = G + rng.int(0, Math.min(floors, 6) - 1) * STOREY + 0.86
      fixture(b, i, r, slot, slot + 0.7, y, y + 0.46, 0, 0.36, style(TEX.TECH, [0.7, 0.69, 0.64], 0, 0.3, 1.1))
    }
  }
  const i = rng.pick(SIDES)
  fixture(b, i, r, 0.12, 0.26, 0, h - 0.9, 0.02, 0.16, style(TEX.PIPE, look.trim, 0, 0.4), 6)
}

const rect = (p) => [p.x * CELL, p.z * CELL, (p.x + p.w) * CELL, (p.z + p.d) * CELL]
const laneSides = (p) => [p.x === 1 ? SIDE.EAST : SIDE.WEST, p.z === 1 ? SIDE.SOUTH : SIDE.NORTH]

const draw = {
  wall(b, p, D, rng, L) {
    const r = rect(p)
    const [x0, z0, x1, z1] = r
    if (p.low) {
      const plain = createRng(p.x * 7 + p.z * 13 + L.cx * 31 + L.cz).pick(BRICKS)
      b.box(x0, 0, z0, x1, G, z1, style(rng.chance(0.25) ? TEX.GRAFFITI : TEX.BRICK, plain, 0, 0.3, rng.chance(0.25) ? 6 : 3), 2)
      b.box(x0 - 0.05, 0, z0 - 0.05, x1 + 0.05, 0.4, z1 + 0.05, style(TEX.CONCRETE, [0.6, 0.58, 0.55]), BULK)
      return
    }
    if (L.home) return compound(b, p, r, rng)
    const along = p.w > p.d
    const parts = p.split ? [[along ? x0 : z0, 15], [24, along ? x1 : z1]] : [[along ? x0 : z0, along ? x1 : z1]]
    parts.forEach(([a, e], k) => {
      const floors = Math.max(1, Math.round((p.h - G) / STOREY))
      house(b, along ? [a, z0, e, z1] : [x0, a, x1, e], G + floors * STOREY, D, createRng(p.s + k))
    })
    if (!p.split) return
    for (let i = 0; i < 2; i++) {
      const c = style(TEX.CONTAINER, rng.pick(CONTAINER_COLORS), 0, 0.4, 2.4)
      const [y, o] = [i * 2.6 - CURB, rng.range(-0.15, 0.15)]
      along ? b.box(15.05, y, z0 + 0.3 + o, 23.95, y + 2.56, z1 - 0.3 + o, c, 1.5, i > 0) : b.box(x0 + 0.3 + o, y, 15.05, x1 - 0.3 + o, y + 2.56, 23.95, c, 1.5, i > 0)
    }
  },
  column(b, p, D, rng, L) {
    const variant = rng.next()
    const tint = rng.pick(BRICKS)
    if (L.home || variant < 0.45) {
      // brick smoke stack
      b.box(0, 0, 0, 3, 7, 3, style(TEX.BRICK, tint, 0, 0.3), 2)
      b.box(-0.1, 7, -0.1, 3.1, 7.4, 3.1, style(TEX.CONCRETE, [0.55, 0.53, 0.5]), 6, true)
      b.cyl(1.5, 7.4, 1.5, 1.25, p.h + 6, style(TEX.BRICK, tint, 0, 0.3), { r1: 0.85, sides: 12, rows: 4, caps: false })
      for (const y of [12, p.h - 1, p.h + 5]) b.cyl(1.5, y, 1.5, 1.3 - (y - 7) * 0.018, y + 0.35, IRON, { sides: 12 })
      return
    }
    b.box(0, 0, 0, 3, 8.4, 3, style(rng.chance(0.4) ? TEX.GRAFFITI : TEX.BRICK, tint, 0, 0.3, 3), 2)
    b.box(-0.15, 8.4, -0.15, 3.15, 8.8, 3.15, style(TEX.CONCRETE, [0.55, 0.53, 0.5]), 6, true)
    waterTank(b, 1.5, 8.8, 1.5, p.h - 12, 1.9)
  },
  gate(b, p, D, rng, L) {
    if (L.home || rng.chance(0.4)) {
      // road sign gantry
      const put = (a0, y0, a1, y1, d0, d1, s) => (p.v ? b.box(d0, y0, a0, d1, y1, a1, s, BULK, true) : b.box(a0, y0, d0, a1, y1, d1, s, BULK, true))
      for (const y of [5.4, 6.4]) for (const d of [1.1, 1.8]) put(14.8, y, 24.2, y + 0.1, d, d + 0.1, IRON)
      for (let a = 15; a < 24; a += 1) {
        const [f, g] = [Math.round(a) % 2 ? 5.45 : 6.45, Math.round(a) % 2 ? 6.45 : 5.45]
        p.v ? b.rod([1.15, f, a], [1.15, g, a + 1], 0.03, IRON, 3) : b.rod([a, f, 1.15], [a + 1, g, 1.15], 0.03, IRON, 3)
      }
      const green = style(TEX.PLATE, [0.03, 0.2, 0.12], 0.05, 0.5)
      put(16.6, 5.1, 22.4, 6.7, 1.98, 2.06, green)
      put(16.6, 5.1, 22.4, 6.7, 0.94, 1.02, green)
      const text = style(TEX.PLATE, [0.85, 0.87, 0.85], 0.12, 0.3)
      for (const d of [0.92, 2.065]) for (const [a, y, w, h] of [[17, 6.1, 3.2, 0.26], [17, 5.6, 2.2, 0.26], [20.9, 5.5, 0.16, 0.9], [20.6, 6.1, 0.76, 0.16]]) put(a, y, a + w, y + h, d, d + 0.016, text)
      return
    }
    const r = p.v ? [0.2, 15, 2.8, 24] : [15, 0.2, 24, 2.8]
    house(b, r, p.h, D, rng, { base: false, escape: false })
    b.box(r[0], 4.75, r[1], r[2], G + 0.9, r[3], style(TEX.CONCRETE, [0.6, 0.58, 0.55]), BULK, true)
  },
  roof(b, p, D, rng, L) {
    const r = rect(p)
    const [x0, z0, x1, z1] = r
    b.box(x0 + 0.05, G - 0.05, z0 + 0.05, x1 - 0.05, G + 0.12, z1 - 0.05, style(TEX.CONCRETE, [0.7, 0.68, 0.64]), 4, true)
    // the door side is open below, a beam closes it
    const lane = p.x === 1 ? [x1 - 3, x1 - 2.6] : [x0 + 2.6, x0 + 3]
    b.box(lane[0], 3.3, z0 + 3, lane[1], G, z1 - 3, style(TEX.CONCRETE, [0.6, 0.58, 0.55]), 3, true)
    const [ox, sign] = [p.x === 1 ? SIDE.EAST : SIDE.WEST, rng.int(0, 15)]
    const h = G + STOREY * (p.up ?? 0)
    house(b, r, p.up ? h : G + 0.12, D, createRng(p.s), { base: false })
    if (!L.home) fixtureSign(b, ox, r, sign)
  },
  block(b, p, D, rng) {
    const shop = laneSides(p)
    house(b, rect(p), p.h, D, rng, { shop })
  },
  tower(b, p, D, rng) {
    const look = lookOf(rng, 60, D)
    let [x0, z0, x1, z1] = rect(p)
    const trim = style(TEX.CONCRETE, look.trim, 0, 0.35)
    for (const i of SIDES) b.side(i, x0, 0, z0, x1, G, z1, style(TEX.SHOP, WHITE, 0, 0.4, 12, { kv: G, m: rng.next() }), 3)
    b.box(x0 - 0.3, G - 0.3, z0 - 0.3, x1 + 0.3, G + 0.3, z1 + 0.3, trim, 6, true)
    let y = G
    while (y < p.h - 5) {
      const top = Math.min(p.h, y + STOREY * rng.int(4, 6))
      const walls = facade(look, y)
      for (const i of SIDES) b.side(i, x0, y, z0, x1, top, z1, walls, 6)
      b.box(x0 - 0.3, top - 0.5, z0 - 0.3, x1 + 0.3, top + 0.4, z1 + 0.3, trim, 6, true)
      const cut = x1 - x0 > 9 && rng.chance(0.7) ? 1.5 : 0
      ;[x0, z0, x1, z1] = [x0 + cut, z0 + cut, x1 - cut, z1 - cut]
      y = top
    }
    const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2]
    b.box(x0 + 2, y, z0 + 2, x1 - 2, y + 3, z1 - 2, trim, 6)
    b.cyl(mx, y + 3, mz, 0.5, y + 14, IRON, { r1: 0.06, sides: 6 })
    b.box(mx - 0.25, y + 14, mz - 0.25, mx + 0.25, y + 14.5, mz + 0.25, style(TEX.PLATE, [1, 0.08, 0.05], 8))
  },
  container(b, p, D, rng) {
    const [x0, z0, x1, z1] = [p.x * CELL + 0.15, p.z * CELL + 0.2, (p.x + p.w) * CELL - 0.15, (p.z + p.d) * CELL - 0.2]
    for (let i = 0; i < p.n; i++) {
      const y = i * 2.6
      const c = rng.pick(CONTAINER_COLORS)
      const [dx, dz] = i ? [rng.range(-0.12, 0.12), rng.range(-0.1, 0.1)] : [0, 0]
      b.box(x0 + dx, y + 0.12, z0 + dz, x1 + dx, y + 2.5, z1 + dz, style(TEX.CONTAINER, c, 0, 0.45, 2.4), 1.5, i > 0)
      const edge = style(TEX.PIPE, shade(c, 0.7), 0, 0.5)
      for (const ex of [x0 + dx, x1 + dx - 0.16]) for (const ez of [z0 + dz - 0.03, z1 + dz - 0.13]) b.box(ex, y, ez, ex + 0.16, y + 2.6, ez + 0.16, edge)
      b.box(x0 + dx, y, z0 + dz - 0.03, x1 + dx, y + 0.16, z1 + dz + 0.03, edge)
      b.box(x0 + dx, y + 2.44, z0 + dz - 0.03, x1 + dx, y + 2.6, z1 + dz + 0.03, edge)
    }
  },
  turbine(b, p, D) {
    const r = p.d * CELL * 0.42
    const [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL, (p.x + p.w) * CELL, (p.z + p.d) * CELL]
    const cz = (z0 + z1) / 2
    const cy = r + 0.7
    b.box(x0 + 0.1, 0, z0 + 0.2, x1 - 0.1, 0.9, z1 - 0.2, style(TEX.CONCRETE, DARK), 2)
    b.box(x0 + 0.05, 0.62, z0 + 0.15, x1 - 0.05, 0.8, z1 - 0.15, style(TEX.HAZARD))
    b.at(x0 + 0.5, cy, cz, { rz: -Math.PI / 2 }, () => {
      const len = x1 - x0 - 1
      b.cyl(0, 0.02, 0, r * 0.86, len, style(TEX.PANEL, shade(D.wall, 1.15), 0, 0.8), { sides: 18, rows: 5 })
      for (let i = 0; i < 5; i++) {
        const y = 0.2 + (i * (len - 0.8)) / 4
        b.cyl(0, y, 0, r, y + 0.42, style(TEX.RUST, D.wall, 0, 0.5), { sides: 18 })
      }
      for (let i = 0; i < 4; i++) {
        const y = 0.85 + (i * (len - 0.8)) / 4
        b.cyl(0, y, 0, r * 0.875, y + 0.16, style(TEX.PLATE, D.accent, 2.4), { sides: 18, caps: false })
      }
      b.cyl(0, len, 0, r * 0.7, len + 0.5, style(TEX.TECH, [0.5, 0.48, 0.46]), { sides: 14, r1: r * 0.4 })
      b.cyl(0, -0.45, 0, r * 0.4, 0.05, style(TEX.TECH, [0.5, 0.48, 0.46]), { sides: 14, r1: r * 0.7 })
    })
    for (const x of [x0 + 1.4, x1 - 1.4]) b.cyl(x, cy + r * 0.8, cz, 0.45, cy + r + 5, style(TEX.PIPE, [0.75, 0.42, 0.28], 0, 0.7), { sides: 9, rows: 3 })
  },
  pipes(b, p, D, rng) {
    const [x, z] = [p.x * CELL, p.z * CELL]
    const colors = [[0.8, 0.42, 0.26], [0.55, 0.6, 0.62], [0.7, 0.62, 0.3], shade(D.accent, 0.6)]
    b.box(x + 0.2, 0, z + 0.2, x + 2.8, 0.35, z + 2.8, style(TEX.CONCRETE, DARK), 1.5)
    for (const [ox, oz, r] of [[0.95, 0.95, 0.52], [2.1, 1.2, 0.34], [1.3, 2.1, 0.42]]) {
      const s = style(TEX.PIPE, rng.pick(colors), 0, 0.75)
      b.cyl(x + ox, 0.35, z + oz, r, p.h, s, { sides: 10, rows: 5 })
      for (const y of [1.2, 3.8, 6.8]) b.cyl(x + ox, y, z + oz, r + 0.09, y + 0.2, style(TEX.RUST, [0.6, 0.5, 0.45]), { sides: 10 })
    }
  },
  tank(b, p, D) {
    const [cx, cz] = [(p.x + p.w / 2) * CELL, (p.z + p.d / 2) * CELL]
    const r = p.w * CELL * 0.46
    const body = p.hot ? [0.72, 0.5, 0.4] : shade(D.wall, 1.2)
    b.cyl(cx, 0, cz, r + 0.12, 0.7, style(TEX.CONCRETE, DARK), { sides: 18 })
    b.cyl(cx, 0.7, cz, r, p.h - 0.9, style(TEX.PANEL, body, 0, 0.7), { sides: 18, rows: 4, caps: false })
    b.cyl(cx, p.h - 0.9, cz, r, p.h, style(TEX.RUST, body, 0, 0.5), { sides: 18, r1: r * 0.55 })
    for (const y of [2.2, p.h - 1.3]) b.cyl(cx, y, cz, r + 0.07, y + 0.25, style(TEX.PIPE, shade(body, 0.6)), { sides: 18 })
    const glow = p.hot ? [1, 0.36, 0.08] : D.accent
    b.cyl(cx, 1.1, cz, r + 0.03, 1.35, style(TEX.PLATE, glow, p.hot ? 3.4 : 1.6), { sides: 18, caps: false })
    b.cyl(cx + r * 0.5, p.h - 0.6, cz, 0.3, p.h + 3.5, style(TEX.PIPE, [0.55, 0.55, 0.55], 0, 0.7), { sides: 8, rows: 2 })
    b.box(cx - 0.3, 0.7, cz + r - 0.02, cx + 0.3, p.h - 0.9, cz + r + 0.12, style(TEX.GRATE, [0.6, 0.6, 0.6]))
  },
  shelf(b, p, D, rng) {
    const [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL + 0.5, (p.x + p.w) * CELL, (p.z + p.d) * CELL - 0.5]
    const post = style(TEX.PIPE, [0.9, 0.42, 0.1], 0, 0.5)
    for (let x = x0; x <= x1; x += CELL) for (const z of [z0, z1 - 0.12]) b.box(Math.min(x, x1 - 0.12), 0, z, Math.min(x, x1 - 0.12) + 0.12, p.h, z + 0.12, post)
    for (const y of [0.25, 1.9, 3.5]) {
      b.box(x0, y, z0, x1, y + 0.12, z1, style(TEX.GRATE, [0.6, 0.6, 0.62]), BULK, true)
      for (let x = x0 + 0.3; x < x1 - 1; x += rng.range(1.1, 1.7)) {
        if (rng.chance(0.25)) continue
        const w = rng.range(0.7, 1)
        b.box(x, y + 0.12, z0 + 0.15, x + w, y + 0.12 + rng.range(0.5, 1.2), z1 - 0.15, style(rng.pick([TEX.CONTAINER, TEX.TECH, TEX.PLATE]), rng.pick(CONTAINER_COLORS), 0, 0.3, 1.5))
      }
    }
  },
  conveyor(b, p, D, rng) {
    const [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL + 0.5, (p.x + p.w) * CELL, (p.z + p.d) * CELL - 0.5]
    b.box(x0, 0.55, z0, x1, 0.8, z1, style(TEX.RUBBER, [0.35, 0.35, 0.36]), 2, true)
    for (const z of [z0 - 0.08, z1]) b.box(x0, 0.45, z, x1, 0.92, z + 0.08, style(TEX.HAZARD))
    for (let x = x0 + 0.4; x < x1; x += 2.6) b.box(x, 0, z0 + 0.1, x + 0.25, 0.55, z1 - 0.1, style(TEX.PIPE, DARK))
    for (let x = x0 + 0.6; x < x1 - 1; x += rng.range(2, 3.2)) b.box(x, 0.8, z0 + 0.45, x + 0.9, 1.25 + rng.next() * 0.4, z1 - 0.45, style(TEX.TECH, [0.8, 0.8, 0.82]))
  },
  armbase(b, p) {
    const [x, z] = [(p.x + 0.5) * CELL, (p.z + 0.5) * CELL]
    b.cyl(x, 0, z, 1.25, 0.3, style(TEX.HAZARD), { sides: 14 })
    b.cyl(x, 0.3, z, 0.9, 1.2, style(TEX.PLATE, [1, 0.55, 0.1], 0, 0.6), { sides: 12, r1: 0.65 })
  },
  chiller(b, p, D) {
    const [x0, z0, x1, z1] = [p.x * CELL + 0.2, p.z * CELL, (p.x + p.w) * CELL - 0.2, (p.z + p.d) * CELL]
    b.box(x0, 0, z0, x1, p.h, z1, style(TEX.TECH, shade(D.wall, 1.1), 0, 0.5), 1.8)
    b.box(x0 - 0.04, 0.5, z0 + 0.2, x1 + 0.04, 0.62, z1 - 0.2, style(TEX.PLATE, D.accent, 4))
    for (let z = z0 + 1.5; z < z1; z += 3) {
      b.cyl((x0 + x1) / 2, p.h, z, 1.1, p.h + 0.5, style(TEX.PIPE, DARK), { sides: 14 })
      b.cyl((x0 + x1) / 2, p.h + 0.5, z, 0.95, p.h + 0.52, style(TEX.GRATE, [0.4, 0.4, 0.4]), { sides: 14 })
      for (const x of [x0 - 0.03, x1 + 0.03]) b.box(x - 0.03, 1, z - 1, x + 0.03, 3, z + 1, style(TEX.GRATE, [0.55, 0.6, 0.6]))
    }
  },
  canal(b, p, D) {
    const [x0, z0, x1, z1] = rect(p)
    const rim = style(TEX.CONCRETE, [0.6, 0.58, 0.55])
    b.face([x0 + 0.4, 0.025, z1 - 0.4], [1, 0, 0], [0, 0, -1], x1 - x0 - 0.8, z1 - z0 - 0.8, style(TEX.PAINT, [0.03 + D.accent[0] * 0.03, 0.1, 0.085], 0.35, 1, 7), 3)
    b.box(x0, 0, z0, x1, 0.2, z0 + 0.4, rim, BULK)
    b.box(x0, 0, z1 - 0.4, x1, 0.2, z1, rim, BULK)
    b.box(x0, 0, z0, x0 + 0.4, 0.2, z1, rim, BULK)
    b.box(x1 - 0.4, 0, z0, x1, 0.2, z1, rim, BULK)
  },
  reactor(b, p, D) {
    const c = 18
    const r = 8.6
    b.cyl(c, 0, c, r, 3, style(TEX.CONCRETE, shade(D.wall, 0.7)), { sides: 24, rows: 2 })
    b.cyl(c, 3, c, r - 0.6, 3.5, style(TEX.HAZARD), { sides: 24 })
    b.cyl(c, 3.5, c, 5.4, p.h - 5, style(TEX.PANEL, shade(D.wall, 0.55), 0, 0.6, 3), { sides: 20, rows: 6, caps: false })
    for (let y = 4.6; y < p.h - 5; y += 4.2) b.cyl(c, y, c, 5.5, y + 0.22, style(TEX.PLATE, D.accent, 3), { sides: 20, caps: false })
    for (let y = 5; y < p.h - 5; y += 4.2) b.cyl(c, y, c, 6.1, y + 1.3, style(TEX.PANEL, D.wall, 0, 0.7), { sides: 20 })
    b.cyl(c, p.h - 5, c, 6.6, p.h, style(TEX.RUST, D.wall), { sides: 20, r1: 3.2 })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      b.cyl(c + Math.cos(a) * 7.4, 3, c + Math.sin(a) * 7.4, 0.4, p.h - 4, style(TEX.PIPE, [0.7, 0.42, 0.3], 0, 0.7), { sides: 8, rows: 4 })
    }
  },
  crane(b, p) {
    const s = style(TEX.PANEL, [0.62, 0.38, 0.07], 0, 0.5)
    const [x0, z0, x1, z1] = [7.5, 10.5, 28.5, 25.5]
    for (const x of [x0, x1]) for (const z of [z0, z1]) b.box(x - 0.4, 0, z - 0.4, x + 0.4, p.h, z + 0.4, s, 3)
    for (const z of [z0, z1]) b.box(x0 - 0.6, p.h, z - 0.5, x1 + 0.6, p.h + 1, z + 0.5, s, 4, true)
    b.box(17, p.h + 1, z0 - 1, 19, p.h + 2, z1 + 1, style(TEX.HAZARD), 4, true)
    b.box(16.6, p.h - 1, 17, 19.4, p.h + 1, 19, style(TEX.TECH, [0.7, 0.7, 0.7]), Infinity, true)
    b.cyl(18, 7, 18, 0.05, p.h, style(TEX.PIPE, DARK), { sides: 5 })
    b.box(16, 5.6, 17, 20, 7, 19, style(TEX.CONTAINER, [0.7, 0.2, 0.12], 0, 0.4, 2.4), 2, true)
  },
  rubble(b, p, D, rng) {
    const [x, z] = [p.x * CELL, p.z * CELL]
    for (let i = 0; i < 9; i++) {
      const w = rng.range(0.4, 1.3)
      b.at(x + rng.range(0.6, 2.4), rng.range(0.05, 0.4), z + rng.range(0.6, 2.4), { ry: rng.next() * 3, rx: rng.range(-0.4, 0.4), rz: rng.range(-0.4, 0.4) }, () => b.cube(0, 0, 0, w, rng.range(0.15, 0.55), w * rng.range(0.4, 1), i % 3 ? style(TEX.CONCRETE, [0.42, 0.4, 0.38], 0, 0.2) : style(TEX.BRICK, [0.46, 0.29, 0.24], 0, 0.2)))
    }
  },
  debris(b, p, D, rng) {
    for (let i = p.w * p.d > 20 ? 14 : 6; i > 0; i--) {
      const w = rng.range(0.1, 0.45)
      b.at(rng.range(p.x, p.x + p.w) * CELL, 0.05, rng.range(p.z, p.z + p.d) * CELL, { ry: rng.next() * 3 }, () => b.cube(0, 0, 0, w, 0.1, w * rng.range(0.3, 1), style(rng.pick([TEX.RUST, TEX.CONCRETE, TEX.WOOD]), [0.44, 0.4, 0.36])))
    }
  },
  car(b, p, D, rng, L) {
    b.at(p.x, onRoad(L, p.x, p.z) ? -CURB : 0, p.z, { ry: p.yaw }, () => drawCar(b, p.kind, p.c))
  },
  signal(b, p) {
    b.at(p.x, 0, p.z, { ry: p.yaw }, () => {
      b.cyl(0, 0, 0, 0.09, 5.9, IRON, { sides: 6 })
      b.cyl(0, 0, 0, 0.17, 0.5, IRON, { sides: 8 })
      b.box(0, 5.62, -0.05, 4.4, 5.72, 0.05, IRON, Infinity, true)
      for (const x of [2.4, 4.2]) {
        b.box(x - 0.16, 4.72, -0.14, x + 0.16, 5.62, 0.14, style(TEX.PLATE, [0.46, 0.33, 0.06], 0, 0.4), Infinity, true)
        ;[[1, 0.1, 0.05], [1, 0.6, 0.08], [0.1, 0.9, 0.4]].forEach((c, k) => {
          for (const z of [-0.155, 0.145]) b.box(x - 0.09, 5.36 - k * 0.27, z, x + 0.09, 5.54 - k * 0.27, z + 0.01, style(TEX.PLATE, c, k === 1 ? 2.6 : 0.12, 0.2))
        })
      }
      b.box(-0.9, 3.05, -0.015, 0.9, 3.3, 0.015, style(TEX.PLATE, [0.04, 0.22, 0.13], 0.05, 0.4), Infinity, true)
    })
  },
  hydrant(b, p) {
    const s = style(TEX.PAINT, [0.42, 0.07, 0.05], 0, 0.5, 2)
    b.cyl(p.x, 0, p.z, 0.17, 0.08, s, { sides: 8 })
    b.cyl(p.x, 0.08, p.z, 0.12, 0.6, s, { sides: 8 })
    b.cyl(p.x, 0.6, p.z, 0.15, 0.78, s, { sides: 8, r1: 0.05 })
    b.box(p.x - 0.2, 0.38, p.z - 0.06, p.x + 0.2, 0.5, p.z + 0.06, s, Infinity, true)
  },
  bin(b, p) {
    b.cyl(p.x, 0, p.z, 0.24, 0.86, style(TEX.GRATE, [0.32, 0.38, 0.34], 0, 0.4, 0.7), { sides: 10, r1: 0.28 })
    b.cyl(p.x, 0.86, p.z, 0.3, 0.92, IRON, { sides: 10 })
    b.at(p.x, 0.95, p.z, { ry: 0.6, rz: 0.4 }, () => b.box(-0.14, 0, -0.1, 0.12, 0.13, 0.12, style(TEX.PLATE, [0.6, 0.58, 0.52]), Infinity, true))
  },
  mail(b, p) {
    const s = style(TEX.PAINT, [0.05, 0.1, 0.24], 0, 0.6, 2)
    b.at(p.x, 0, p.z, { ry: p.yaw }, () => {
      b.box(-0.26, 0.16, -0.24, 0.26, 1, 0.24, s, Infinity, true)
      b.at(0, 1, -0.24, { rx: Math.PI / 2 }, () => b.cyl(0, 0, 0, 0.26, 0.48, s, { sides: 12 }))
      for (const x of [-0.2, 0.14]) for (const z of [-0.18, 0.12]) b.box(x, 0, z, x + 0.06, 0.16, z + 0.06, s)
    })
  },
  papers(b, p, D, rng) {
    b.at(p.x, 0, p.z, { ry: p.yaw }, () => {
      const s = style(TEX.PAINT, rng.pick([[0.4, 0.06, 0.05], [0.05, 0.14, 0.3], [0.5, 0.4, 0.08]]), 0, 0.5, 2)
      b.box(-0.24, 0.3, -0.2, 0.24, 1.08, 0.2, s, Infinity, true)
      b.box(-0.18, 0.62, 0.2, 0.18, 1, 0.21, style(TEX.PLATE, [0.7, 0.68, 0.6]))
      b.box(-0.16, 0, -0.12, 0.16, 0.3, 0.12, IRON)
    })
  },
  meter(b, p) {
    b.cyl(p.x, 0, p.z, 0.035, 1.05, IRON, { sides: 6 })
    b.box(p.x - 0.09, 1.05, p.z - 0.07, p.x + 0.09, 1.34, p.z + 0.07, style(TEX.PLATE, [0.32, 0.33, 0.34], 0, 0.7), Infinity, true)
  },
  bags(b, p, D, rng) {
    const s = style(TEX.PAINT, [0.022, 0.022, 0.025], 0, 0.5, 2)
    for (let i = rng.int(2, 5); i > 0; i--) {
      const r = rng.range(0.2, 0.32)
      b.at(p.x + rng.range(-0.4, 0.4), 0, p.z + rng.range(-0.4, 0.4), { ry: rng.next() * 6 }, () => {
        b.cyl(0, 0, 0, r * 0.8, r * 0.7, s, { sides: 7, r1: r, caps: false })
        b.cyl(0, r * 0.7, 0, r, r * 1.5, s, { sides: 7, r1: r * 0.2 })
      })
    }
  },
  billboard(b, p, D, rng) {
    b.at(p.x, 0, p.z, { ry: p.yaw }, () => {
      for (const x of [-2.6, 2.6]) b.box(x - 0.16, 0, -0.16, x + 0.16, 6.2, 0.16, IRON, 3)
      b.box(-4.2, 5.7, -0.2, 4.2, 9.9, 0.2, style(TEX.PLATE, [0.3, 0.3, 0.3]), Infinity, true)
      const s = style(TEX.BOARD, WHITE, 0.12, 0.3)
      b.picture(SIDE.SOUTH, -4.1, 5.8, 0, 4.1, 9.8, 0.215, s, BOARDS, rng.int(0, 7))
      b.picture(SIDE.NORTH, -4.1, 5.8, -0.215, 4.1, 9.8, 0, s, BOARDS, rng.int(0, 7))
      b.box(-4.2, 5.5, 0.2, 4.2, 5.55, 0.9, style(TEX.GRATE, [0.5, 0.5, 0.5], 0, 0.3, 1), Infinity, true)
    })
  },
  tree(b, p, D, rng) {
    const bark = style(TEX.WOOD, [0.42, 0.38, 0.35], 0, 0.1, 1.2)
    const grow = (from, dir, len, r, depth) => {
      const to = from.map((v, i) => v + dir[i] * len)
      b.rod(from, to, r, bark, depth > 1 ? 6 : 3)
      if (!depth) return
      for (let i = depth > 1 ? 4 : 3; i > 0; i--) {
        const a = rng.next() * 6.28
        const lean = rng.range(0.35, 0.95)
        const d = [dir[0] * 0.5 + Math.cos(a) * lean, dir[1] * 0.6 + 0.35, dir[2] * 0.5 + Math.sin(a) * lean]
        const l = Math.hypot(...d)
        const t = rng.range(0.55, 1)
        grow(from.map((v, k) => v + (to[k] - v) * t), d.map((v) => v / l), len * rng.range(0.52, 0.74), r * 0.5, depth - 1)
      }
    }
    grow([p.x, 0, p.z], [rng.range(-0.08, 0.08), 1, rng.range(-0.08, 0.08)], rng.range(2.4, 3.2), 0.13, 3)
  },
  wires(b, p) {
    for (const [o, y] of [[0, 9.2], [0.3, 8.7]]) {
      let last = null
      for (let i = 0; i <= 5; i++) {
        const t = i / 5
        const at = [15 + t * 9, y - Math.sin(t * Math.PI) * 0.8, p.z + o]
        if (last) b.rod(last, at, 0.018, RAILING, 3)
        last = at
      }
    }
  },
  rail(b, p) {
    const steel = style(TEX.PIPE, [0.3, 0.36, 0.34], 0, 0.4, 3)
    for (const x of [4.5, 14.2, 24.8, 31.5]) {
      for (const z of [15.5, 23.5]) b.box(x - 0.17, 0, z - 0.17, x + 0.17, 5.9, z + 0.17, steel, 2)
      b.box(x - 0.2, 5.6, 15.2, x + 0.2, 6.2, 23.8, steel, 3, true)
    }
    for (const z of [16.6, 18.6, 20.2, 22.2]) {
      b.box(0, 6.2, z - 0.05, CHUNK_M, 7.1, z + 0.05, steel, 6, true)
      b.box(0, 6.2, z - 0.18, CHUNK_M, 6.25, z + 0.18, steel, 6, true)
      b.box(0, 7.42, z - 0.04, CHUNK_M, 7.54, z + 0.04, style(TEX.PIPE, [0.5, 0.42, 0.36], 0, 0.9, 3), 12)
    }
    for (let x = 0.4; x < CHUNK_M; x += 1.2) b.box(x, 7.1, 16.1, x + 0.34, 7.42, 22.7, style(TEX.WOOD, [0.45, 0.4, 0.36]), Infinity, true)
    for (const z of [15.9, 22.8]) {
      b.box(0, 7.3, z, CHUNK_M, 7.36, z + 0.1, steel, 12, true)
      b.box(0, 8.2, z + 0.02, CHUNK_M, 8.26, z + 0.08, steel, 12, true)
      for (let x = 0; x < CHUNK_M; x += 3) b.box(x, 7.1, z + 0.02, x + 0.06, 8.2, z + 0.08, steel)
    }
  },
  overpipes(b, p, D, rng) {
    const x = (p.x + 0.5) * CELL
    ;[[-0.9, 0.34], [-0.1, 0.24], [0.6, 0.42]].forEach(([dx, r], i) => {
      const s = style(TEX.PIPE, rng.pick([[0.8, 0.42, 0.26], [0.55, 0.6, 0.62], shade(D.accent, 0.55)]), 0, 0.75)
      b.at(x + dx, p.h + 0.2 + i * 0.12, 0, { rx: Math.PI / 2 }, () => b.cyl(0, 0.02, 0, r, CHUNK_M, s, { sides: 8, rows: 12, caps: false }))
    })
    for (let z = 3; z < CHUNK_M; z += 7.5) b.box(x - 1.4, p.h - 0.35, z, x + 1.3, p.h - 0.15, z + 0.25, style(TEX.RUST, [0.6, 0.55, 0.5]), Infinity, true)
  },
}

function fixtureSign(b, i, r, sign) {
  const [ax, az] = onSide(i, r, 3.3, 0)
  const [bx, bz] = onSide(i, r, 8.7, 0.16)
  const box = [Math.min(ax, bx), 3.24, Math.min(az, bz), Math.max(ax, bx), 4.1, Math.max(az, bz)]
  b.box(...box, style(TEX.PLATE, [0.12, 0.12, 0.13]), Infinity, true)
  b.picture(i, box[0] - (i === SIDE.WEST ? 0.012 : 0), 3.28, box[2], box[3] + (i === SIDE.EAST ? 0.012 : 0), 4.06, box[5], style(TEX.SIGN, WHITE, 0.7, 0.4), SIGNS, sign)
}

// the wall around the home sector
function compound(b, p, [x0, z0, x1, z1], rng) {
  const along = p.w > p.d
  const len = along ? x1 - x0 : z1 - z0
  const brick = style(TEX.BRICK, BRICKS[1], 0, 0.3)
  b.box(x0 + (along ? 0 : 0.2), 0, z0 + (along ? 0.2 : 0), x1 - (along ? 0 : 0.2), p.h, z1 - (along ? 0.2 : 0), brick, 2)
  for (const i of along ? [SIDE.SOUTH, SIDE.NORTH] : [SIDE.EAST, SIDE.WEST]) {
    if (!rng.chance(0.6)) continue
    const at = rng.int(0, Math.floor((len - 6) / 3)) * 3
    const [ax, az] = onSide(i, [x0, z0, x1, z1], at, -0.19)
    const [bx, bz] = onSide(i, [x0, z0, x1, z1], at + 6, -0.19)
    b.side(i, Math.min(ax, bx), 0.5, Math.min(az, bz), Math.max(ax, bx), Math.min(p.h - 0.5, 6), Math.max(az, bz), style(TEX.GRAFFITI, BRICKS[1], 0, 0.3, 6), 2)
  }
  const trim = style(TEX.CONCRETE, [0.6, 0.58, 0.55])
  b.box(x0, 0, z0, x1, 0.5, z1, trim, BULK)
  b.box(x0 - 0.06, p.h - 0.3, z0 - 0.06, x1 + 0.06, p.h, z1 + 0.06, trim, BULK, true)
  for (let i = 0; i <= len; i += 3) {
    const m = Math.min(len - 0.28, Math.max(0.28, i))
    along ? b.box(x0 + m - 0.28, 0.5, z0 + 0.04, x0 + m + 0.28, p.h - 0.3, z1 - 0.04, brick, 3) : b.box(x0 + 0.04, 0.5, z0 + m - 0.28, x1 - 0.04, p.h - 0.3, z0 + m + 0.28, brick, 3)
  }
  for (const k of [0.25, 0.5, 0.75]) {
    const y = p.h + k
    along ? b.box(x0, y, (z0 + z1) / 2, x1, y + 0.02, (z0 + z1) / 2 + 0.02, RAILING, Infinity, true) : b.box((x0 + x1) / 2, y, z0, (x0 + x1) / 2 + 0.02, y + 0.02, z1, RAILING, Infinity, true)
  }
}

const CURBSTONE = style(TEX.CONCRETE, [0.82, 0.8, 0.76], 0, 0.3)
const PAINTED = style(TEX.PLATE, [0.52, 0.51, 0.47], 0, 0.25, 1.4)
const YELLOW = style(TEX.PLATE, [0.5, 0.33, 0.06], 0, 0.25, 1.4)

function ground(b, L, D, rng) {
  const plane = (x0, z0, x1, z1, y, s, seg = b.simple === 1 ? 3 : 1.5) => b.face([x0, y, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, s, seg)
  const tar = style(TEX.ASPHALT, D.floor.map((v) => 0.62 + v * 0.42), 0, 0.75, 6)
  const slabs = style(TEX.SIDEWALK, D.floor.map((v) => 0.55 + v * 0.5), 0, 0.6)
  if (L.start) {
    plane(0, 0, CHUNK_M, CHUNK_M, 0, tar)
    for (let x = 4.5; x < 32; x += 2.7) for (const [a, e] of [[1.2, 5.8], [30.2, 34.8]]) plane(x, a, x + 0.11, e, 0.012, PAINTED, Infinity)
    return
  }
  const low = L.home ? 0 : -CURB
  const kinds = { yard: style(TEX.DIRT, [0.85, 0.84, 0.82], 0, 0.3, 4), empty: tar, block: null }
  const industrial = style(TEX.CONCRETE, [0.72, 0.71, 0.69], 0, 0.5, 4)
  if (L.hall) {
    // roads end at a square around the big structure
    const cuts = [0, 7.5, ROAD0, ROAD1, 28.5, CHUNK_M]
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 5; i++) {
        const road = onRoad(L, (cuts[i] + cuts[i + 1]) / 2, (cuts[j] + cuts[j + 1]) / 2)
        plane(cuts[i], cuts[j], cuts[i + 1], cuts[j + 1], road ? low : 0, road ? tar : slabs)
      }
    }
    for (const e of [ROAD0, ROAD1]) {
      const o = e === ROAD0 ? -0.18 : 0
      for (const [a, z] of [[0, 7.5], [28.5, CHUNK_M]]) {
        b.box(e + o, low - 0.01, a, e + o + 0.18, 0.015, z, CURBSTONE, BULK)
        b.box(a, low - 0.01, e + o, z, 0.015, e + o + 0.18, CURBSTONE, BULK)
      }
    }
    for (const z of [7.5, 28.32]) {
      b.box(ROAD0, low - 0.01, z, ROAD1, 0.015, z + 0.18, CURBSTONE, BULK)
      b.box(z, low - 0.01, ROAD0, z + 0.18, 0.015, ROAD1, CURBSTONE, BULK)
    }
    return
  }
  plane(ROAD0, 0, ROAD1, CHUNK_M, low, tar)
  plane(0, ROAD0, ROAD0, ROAD1, low, tar)
  plane(ROAD1, ROAD0, CHUNK_M, ROAD1, low, tar)
  for (const [qx, qz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const [x0, x1] = qx ? [ROAD1, CHUNK_M] : [0, ROAD0]
    const [z0, z1] = qz ? [ROAD1, CHUNK_M] : [0, ROAD0]
    const [a0, a1] = qx ? [24, 36] : [3, 15]
    const [c0, c1] = qz ? [24, 36] : [3, 15]
    const q = L.quads.find((k) => (k.x > 5) === !!qx && (k.z > 5) === !!qz)
    plane(x0, z0, x1, c0, 0, slabs)
    plane(x0, c1, x1, z1, 0, slabs)
    plane(x0, c0, a0, c1, 0, slabs)
    plane(a1, c0, x1, c1, 0, slabs)
    const inner = q ? (q.name in kinds ? kinds[q.name] : industrial) : slabs
    if (inner) plane(a0, c0, a1, c1, q?.name === 'yard' ? 0.01 : 0, q?.lot === 'green' ? kinds.yard : inner)
    if (q?.lot === 'park') for (let k = 0; k <= 4; k++) for (const x of [a0 + 0.4, a0 + 6.8]) plane(x, Math.min(c0 + k * 3, c1 - 0.1), x + 4.8, Math.min(c0 + k * 3, c1 - 0.1) + 0.1, 0.012, PAINTED, Infinity)
    if (q?.lot === 'court') {
      for (const [x, z, w, d] of [[1, 1, 10, 0.08], [1, 10.9, 10, 0.08], [1, 1, 0.08, 10], [10.9, 1, 0.08, 10], [1, 5.96, 10, 0.08], [4.2, 1, 0.08, 3.6], [7.7, 1, 0.08, 3.6], [4.2, 4.6, 3.58, 0.08]]) plane(a0 + x, c0 + z, a0 + x + w, c0 + z + d, 0.012, PAINTED, Infinity)
    }
    const [ex, ez] = [qx ? ROAD1 : ROAD0 - 0.18, qz ? ROAD1 : ROAD0 - 0.18]
    if (L.home) continue
    b.box(ex, low - 0.01, z0, ex + 0.18, 0.015, z1, CURBSTONE, BULK)
    b.box(x0, low - 0.01, ez, x1, 0.015, ez + 0.18, CURBSTONE, BULK)
  }
  // roads that run into the home sector climb a step
  if (!L.home) {
    const step = [[-1, 0, 0, ROAD0, 0.2, ROAD1], [1, 0, 35.8, ROAD0, 36, ROAD1], [0, -1, ROAD0, 0, ROAD1, 0.2], [0, 1, ROAD0, 35.8, ROAD1, 36]]
    for (const [dx, dz, ...r] of step) if (isHome(L.cx + dx, L.cz + dz)) b.box(r[0], low, r[1], r[2], 0.005, r[3], CURBSTONE, BULK)
  }

  // worn paint, manholes and drains
  const y = low + 0.012
  const zebra = rng.chance(0.7)
  for (const [a, e] of [[0.3, 13], [26, 35.7]]) {
    for (const o of [-0.16, 0.06]) {
      for (let k = a; k < e - 1; k += 3.1) {
        if (rng.chance(0.12)) continue
        plane(19.5 + o, k, 19.6 + o, Math.min(e, k + 3.1), y, YELLOW, 1.6)
        plane(k, 19.5 + o, Math.min(e, k + 3.1), 19.6 + o, y, YELLOW, 1.6)
      }
    }
  }
  if (zebra) {
    for (const c of [14.2, 23.2]) {
      for (let k = 16.6; k < 22.2; k += 0.98) {
        if (rng.chance(0.86)) plane(k, c, k + 0.5, c + 1.6, y, PAINTED, 1.6)
        if (rng.chance(0.86)) plane(c, k, c + 1.6, k + 0.5, y, PAINTED, 1.6)
      }
    }
  }
  const lid = style(TEX.GRATE, [0.5, 0.48, 0.46], 0, 0.6, 0.5)
  b.cyl(rng.range(18.4, 20.8), low, rng.range(4, 12), 0.36, low + 0.014, lid, { sides: 12 })
  b.cyl(rng.range(26, 34), low, rng.range(18.4, 20.8), 0.36, low + 0.014, lid, { sides: 12 })
  if (!L.home) for (const [x, z] of [[ROAD0 + 0.05, 12.6], [ROAD1 - 0.55, 24.4]]) plane(x, z, x + 0.5, z + 0.9, y, lid)
  const scrap = style(TEX.PLATE, [0.55, 0.53, 0.47], 0, 0.1, 1)
  for (let i = 0; i < 14; i++) {
    const [x, z] = [rng.range(1, 35), rng.range(1, 35)]
    if (onRoad(L, x, z) !== onRoad(L, x + 0.3, z + 0.3) || L.h[Math.floor(z / CELL) * N + Math.floor(x / CELL)]) continue
    b.at(x, (onRoad(L, x, z) ? low : 0) + 0.02, z, { ry: rng.next() * 6 }, () => b.side(SIDE.TOP, 0, 0, 0, 0.21, 0, 0.29, scrap))
  }
}

// cobra-head street lamp, the arm reaches over the road
function lampBody(b, l) {
  const glow = style(TEX.PLATE, l.c, l.dead ? 0.1 : 5)
  if (l.kind === 'pole') {
    const dir = [Math.sign(19.5 - l.x), 0]
    b.cyl(l.x, 0, l.z, 0.13, 0.7, IRON, { sides: 8 })
    b.cyl(l.x, 0.7, l.z, 0.075, l.y + 0.5, IRON, { sides: 6, r1: 0.05 })
    b.rod([l.x, l.y + 0.45, l.z], [l.x + dir[0] * 1.1, l.y + 0.62, l.z], 0.035, IRON, 5)
    b.box(l.x + dir[0] * 1.3 - 0.32, l.y + 0.54, l.z - 0.13, l.x + dir[0] * 1.3 + 0.32, l.y + 0.68, l.z + 0.13, IRON, Infinity, true)
  } else if (l.kind === 'wall' || l.kind === 'hang' || l.kind === 'ceiling') b.box(l.x - 0.17, l.y - 0.08, l.z - 0.25, l.x + 0.17, l.y + 0.08, l.z + 0.25, l.kind === 'ceiling' ? glow : IRON, Infinity, true)
}

const SKY_DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2 + 0.2), Math.sin((i / 8) * Math.PI * 2 + 0.2)])
const SKY_STEPS = [1.4, 3.2, 6, 10, 16, 24]

function bake(b, L, lamps, sample) {
  const n = b.count
  const light = new Uint8Array(n * 4)
  const blotch = (x, z) => {
    const v = Math.sin(x * 0.61 + Math.sin(z * 0.37) * 2.1) * Math.sin(z * 0.53 + Math.sin(x * 0.29) * 1.7)
    return 0.93 + v * 0.1
  }
  const [wx, wz] = [L.cx * CHUNK_M, L.cz * CHUNK_M]
  let [lx, ly, lz, lnx, lnz, lny, seen] = [NaN, 0, 0, 0, 0, 0, 1]
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]]
    const [nx, ny, nz] = [b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2]]
    let ao = 1
    if (y < 0.1 && ny > 0.9) {
      for (const [dx, dz] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) if (sample(x + dx, z + dz).h > 0.8) ao *= 0.76
    } else if (y < 3) ao = 0.7 + 0.3 * Math.min(1, Math.max(0, y) / 2.2)
    b.col[i * 4 + 3] = ao
    if (b.mat[i * 4] < FACADE && ny > 0.9 && y < 0.2) for (let k = 0; k < 3; k++) b.col[i * 4 + k] *= blotch(x + wx, z + wz)

    const [ox, oy, oz] = [x + nx * 0.3, y + ny * 0.3 + 0.05, z + nz * 0.3]
    const under = sample(ox, oz)
    const roofed = y < 4.1 && under.roof

    // share of open sky above the point, small props reuse the answer of their neighbour
    if (Math.abs(x - lx) + Math.abs(y - ly) + Math.abs(z - lz) > 0.5 || nx * lnx + ny * lny + nz * lnz < 0.7) {
      let [open, total] = [0, 0]
      if (!roofed) {
        for (const [dx, dz] of SKY_DIRS) {
          const face = dx * nx + dz * nz
          const weight = ny > 0.5 ? 1 : 0.25 + Math.max(0, face)
          if (face < -0.3) continue
          let tan = 0
          for (const s of SKY_STEPS) {
            const top = sample(ox + dx * s, oz + dz * s).vis - oy
            if (top > tan * s) tan = top / s
          }
          open += weight * (1 - tan / Math.hypot(1, tan))
          total += weight
        }
      }
      seen = roofed ? 0.05 : total ? 0.16 + 0.84 * (open / total) : 0.3
      ;[lx, ly, lz, lnx, lny, lnz] = [x, y, z, nx, ny, nz]
    }

    let [r, g, bl] = [0, 0, 0]
    for (const l of lamps) {
      const [dx, dy, dz] = [l.x - ox, l.y - oy, l.z - oz]
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > l.r * l.r || !!roofed !== !!l.roofed) continue
      const d = Math.sqrt(d2)
      let blocked = false
      const steps = Math.floor(d / 1.3)
      for (let k = 1; k < steps && !blocked; k++) {
        const t = k / steps
        if (sample(ox + dx * t, oz + dz * t).h > oy + dy * t + 0.1) blocked = true
      }
      if (blocked) continue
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
    const x = l.x + ox + (l.kind === 'pole' ? Math.sign(19.5 - l.x) * 1.3 : 0)
    const y = l.y + (l.kind === 'pole' ? 0.5 : 0)
    this.quad(x, y, l.z + oz, l, l.kind === 'ceiling' ? 2 : 0, [[-1.6, -1.6, -1, -1], [1.6, -1.6, 1, -1], [1.6, 1.6, 1, 1], [-1.6, 1.6, -1, 1]], l.kind === 'ceiling' ? 0.5 : 1.7)
    if (far || (l.kind !== 'pole' && l.kind !== 'hang')) return
    this.quad(x, y, l.z + oz, l, 1, [[-y * 0.75, -y, -1, 0], [y * 0.75, -y, 1, 0], [0.35, 0, 1, 1], [-0.35, 0, -1, 1]], 0.1)
  }

  pack() {
    return { pos: new Float32Array(this.pos), off: new Float32Array(this.off), uv: new Float32Array(this.uv), col: new Float32Array(this.col), idx: this.pos.length > 190000 ? new Uint32Array(this.idx) : new Uint16Array(this.idx) }
  }
}

export function buildChunk(getLayout, cx, cz, simple = false) {
  const L = getLayout(cx, cz)
  const D = DISTRICTS[L.district]
  const b = new GeoBuilder(simple)
  ground(b, L, D, createRng(cx * 71 + cz * 1009 + 5))
  for (const p of L.props) draw[p.t](b, p, D, createRng(p.s), L)
  for (const h of L.hazards) {
    if (h.t !== 'steam') continue
    const y = onRoad(L, h.x, h.z) ? -CURB : 0
    b.cyl(h.x, y, h.z, 0.75, y + 0.05, style(TEX.HAZARD, [0.8, 0.8, 0.8]), { sides: 12 })
    b.cyl(h.x, y + 0.05, h.z, 0.55, y + 0.07, style(TEX.GRATE, [0.5, 0.4, 0.35], 0, 0.5, 0.8), { sides: 12 })
  }
  for (const l of L.lamps) lampBody(b, l)

  const none = { h: 0, roof: 0, vis: 0 }
  const near = new Map()
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) near.set(dz * 3 + dx, getLayout(cx + dx, cz + dz))
  const out = { h: 0, roof: 0, vis: 0 }
  const sample = (x, z) => {
    const gx = Math.floor(x / CELL)
    const gz = Math.floor(z / CELL)
    const M = near.get(Math.floor(gz / N) * 3 + Math.floor(gx / N))
    if (!M) return none
    const i = (((gz % N) + N) % N) * N + (((gx % N) + N) % N)
    out.h = M.h[i]
    out.roof = M.roof[i]
    out.vis = M.vis[i]
    return out
  }
  const lamps = []
  for (const [key, M] of near) {
    if (!M) continue
    const dz = Math.round(key / 3)
    const dx = key - dz * 3
    for (const l of M.lamps) {
      const x = l.x + dx * CHUNK_M
      const z = l.z + dz * CHUNK_M
      if (x < -l.r || z < -l.r || x > CHUNK_M + l.r || z > CHUNK_M + l.r) continue
      lamps.push({ ...l, x, z, roofed: l.y < 4.2 ? sample(x, z).roof : 0 })
    }
  }
  const light = bake(b, L, lamps, sample)
  const glows = new Glows()
  for (const l of L.lamps) glows.lamp(l, 0, 0)
  let top = 0
  for (const v of L.vis) top = Math.max(top, v)
  for (const p of L.props) top = Math.max(top, p.h)
  const cuts = b.sorted()
  return { solid: b.pack(light), glow: glows.pack(), top: top + 16, cuts }
}

// every chunk as a handful of boxes, for the skyline beyond the loaded streets
export function buildFar(getLayout) {
  const b = new GeoBuilder()
  const glows = new Glows()
  // where every chunk starts in both index buffers
  const starts = [[], []]
  const tops = new Float32Array(WORLD * WORLD)
  const walls = (r, y0, y1, s) => SIDES.forEach((i) => b.side(i, r[0], y0, r[1], r[2], y1, r[3], s))
  const roof = style(TEX.ROOF, WHITE, 0, 0.2, 5)
  for (let cz = 0; cz < WORLD; cz++) {
    for (let cx = 0; cx < WORLD; cx++) {
      const L = getLayout(cx, cz)
      const D = DISTRICTS[L.district]
      const [ox, oz] = [cx * CHUNK_M, cz * CHUNK_M]
      starts[0].push(b.idx.length)
      starts[1].push(glows.idx.length)
      const from = b.count
      const mass = (r, h, rng, base = 0) => {
        const look = lookOf(rng, h, D)
        const at = [r[0] + ox, r[1] + oz, r[2] + ox, r[3] + oz]
        if (!base) walls(at, 0, G, style(TEX.BRICK, look.wall === TEX.STONE || look.wall === TEX.OFFICE ? [0.72, 0.7, 0.68] : look.tint))
        if (h > G + 0.2) walls(at, G, h, facade(look, G))
        b.side(SIDE.TOP, at[0], h + 0.6, at[1], at[2], h + 0.6, at[3], roof)
        if (h > G + 0.2) walls([at[0] - 0.3, at[1] - 0.3, at[2] + 0.3, at[3] + 0.3], h - 0.6, h + 0.6, style(TEX.CONCRETE, look.trim))
      }
      const plain = (r, h, s) => b.box(r[0] + ox, 0, r[1] + oz, r[2] + ox, h, r[3] + oz, s)
      const cuts = [0, ROAD0, ROAD1, CHUNK_M]
      const [tar, slabs] = [style(TEX.ASPHALT, [0.88, 0.88, 0.88], 0, 0.4, 6), style(TEX.SIDEWALK, [0.85, 0.85, 0.85], 0, 0.3)]
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) b.side(SIDE.TOP, cuts[i] + ox, -CURB, cuts[j] + oz, cuts[i + 1] + ox, -CURB, cuts[j + 1] + oz, i === 1 || j === 1 ? tar : slabs)
      for (const p of L.props) {
        const r = rect(p)
        const rng = createRng(p.s)
        if (p.t === 'block') mass(r, p.h, rng)
        else if (p.t === 'roof') mass(r, G + STOREY * (p.up ?? 0), rng)
        else if (p.t === 'wall' && !p.low) {
          if (L.home) plain(r, p.h, style(TEX.BRICK, BRICKS[1]))
          else if (!p.split) mass(r, p.h, rng)
          else {
            const along = p.w > p.d
            mass(along ? [r[0], r[1], 15, r[3]] : [r[0], r[1], r[2], 15], p.h, createRng(p.s))
            mass(along ? [24, r[1], r[2], r[3]] : [r[0], 24, r[2], r[3]], p.h, createRng(p.s + 1))
          }
        } else if (p.t === 'tower') {
          const look = lookOf(rng, 60, D)
          walls([r[0] + ox + 1, r[1] + oz + 1, r[2] + ox - 1, r[3] + oz - 1], 0, p.h * 0.6, facade(look, 0))
          b.box(r[0] + ox + 3, p.h * 0.6, r[1] + oz + 3, r[2] + ox - 3, p.h, r[3] + oz - 3, facade(look, p.h * 0.6))
        } else if (p.t === 'column') b.cyl(1.5 + ox, 0, 1.5 + oz, 1.4, p.h + 4, style(TEX.BRICK, BRICKS[1]), { sides: 5, r1: 0.9 })
        else if (p.h > 3 && p.w > 1 && p.t !== 'wall') plain([r[0] + 0.5, r[1] + 0.5, r[2] - 0.5, r[3] - 0.5], p.h, style(TEX.PANEL, shade(D.wall, 0.9)))
      }
      for (const l of L.lamps) if (l.kind === 'pole' || l.kind === 'wall') glows.lamp(l, ox, oz, true)
      let top = 0
      for (let i = from; i < b.count; i++) top = Math.max(top, b.pos[i * 3 + 1])
      tops[cz * WORLD + cx] = Math.max(top, 9)
    }
  }
  const solid = b.pack()
  delete solid.light
  starts[0].push(b.idx.length)
  starts[1].push(glows.idx.length)
  return { solid, glow: glows.pack(), starts: starts.map((s) => Uint32Array.from(s)), tops }
}
