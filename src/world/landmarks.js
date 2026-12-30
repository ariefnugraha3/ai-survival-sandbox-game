import { createRng } from '../core/rng.js'
import { BOARDS, SIDE, TEX, shade, style } from '../procedural/GeoBuilder.js'
import { DECK_Y } from './city.js'
import { IRON, PALE, SIDES, TRIM, WHITE, band, board, dome, flag, hip, portico, rectOf, walls } from './buildings.js'

const MARBLE = (k = 1, scale = 4) => style(TEX.MARBLE, [0.98 * k, 0.97 * k, 0.94 * k], 0, 0.6, scale)
const LAWN = style(TEX.GRASS, [0.9, 0.95, 0.82], 0, 0.3, 4)
const BRONZE = style(TEX.PLATE, [0.2, 0.16, 0.1], 0, 0.7, 2, { m: 0.6 })
const GOLD = style(TEX.PLATE, [1, 0.62, 0.16], 0.18, 0.9, 2, { m: 0.85 })
const TILE = style(TEX.TILES, [0.66, 0.27, 0.17], 0, 0.3, 2.4)
const GREY = style(TEX.CONCRETE, [0.62, 0.61, 0.58], 0, 0.3)
const POOL = style(TEX.PAINT, [0.05, 0.12, 0.13], 0, 1, 7)
const flat = (b, r, y, s) => b.side(SIDE.TOP, r[0], y, r[1], r[2], y, r[3], s, 6)
const column = (b, x, z, y0, y1, r, s = PALE, sides = 12) => {
  b.box(x - r * 1.4, y0, z - r * 1.4, x + r * 1.4, y0 + 0.3, z + r * 1.4, s)
  b.cyl(x, y0 + 0.3, z, r, y1 - 0.35, s, { sides, r1: r * 0.85, caps: false, rows: 2 })
  b.box(x - r * 1.35, y1 - 0.35, z - r * 1.35, x + r * 1.35, y1, z + r * 1.35, s, Infinity, true)
}
// square ring of points that a loft can run through
const square = (h, y) => [[-h, y, h], [-h, y, -h], [h, y, -h], [h, y, h], [-h, y, h]]
const figure = (b, x, y, z, s, turn = 0, arm = 1) => {
  b.at(x, y, z, { ry: turn, s }, () => {
    for (const k of [-0.16, 0.16]) b.cyl(k, 0, k * 0.8, 0.12, 0.95, BRONZE, { sides: 6, r1: 0.15, caps: false })
    b.cyl(0, 0.9, 0, 0.22, 1.55, BRONZE, { sides: 8, r1: 0.27 })
    b.blob(0, 1.78, 0, 0.15, 0.18, BRONZE, createRng(3), 0.04, 7, 4)
    b.rod([0.25, 1.45, 0], [0.42, arm ? 2.25 : 1, 0.15], 0.07, BRONZE, 5)
    b.rod([-0.25, 1.45, 0], [-0.45, 1, 0.2], 0.07, BRONZE, 5)
  })
}

// every landmark stands around its own centre with the front towards +z. level 3 is the version for the horizon
const draw = {
  monas(b, B, rng, level) {
    const far = level === 3
    const shaft = MARBLE(1, 5)
    if (!far) {
      flat(b, [-29, -29, 29, 29], 0.02, style(TEX.MARBLE, [0.82, 0.8, 0.76], 0, 0.6, 3))
      for (const [x, z] of [[-29, 0], [29, 0]]) b.box(x - 0.4, 0, z - 29, x + 0.4, 0.5, z + 29, MARBLE(0.8), 5)
    }
    // the cup: a square bowl that flares out to the yard at 17 metres
    const rings = [[9.4, 0], [8.6, 3], [8.8, 7], [11.5, 11], [16.5, 14], [22.4, 15.6], [22.6, 17.2]].map(([h, y]) => square(h, y))
    b.loft(rings, () => shaft, 0.8)
    flat(b, [-22.6, -22.6, 22.6, 22.6], 17.2, MARBLE(0.9))
    if (!far) for (const i of SIDES) b.side(i, -22.5, 17.2, -22.5, 22.5, 18.3, 22.5, style(TEX.GRATE, [0.8, 0.7, 0.4], 0, 0.6, 1))
    // the tapering needle
    const n = far ? 4 : 9
    b.loft(Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      return square(1.9 + 2.9 * (1 - t) ** 2.2, 17.2 + 94 * t)
    }), () => shaft, 0.8)
    for (const o of [-1, 1]) for (const [w, d] of [[0.5, 0.2], [0.2, 0.5]]) b.box(o * w * 4 - 0.25, 17.2, o * d * 4 - 0.25, o * w * 4 + 0.25, 108, o * d * 4 + 0.25, MARBLE(0.85, 6), 14)
    b.loft([[1.9, 110], [5.4, 112.4], [5.6, 115]].map(([h, y]) => square(h, y)), () => shaft, 0.8)
    b.box(-5.6, 115, -5.6, 5.6, 115.3, 5.6, MARBLE(0.9), 6, true)
    if (!far) for (const i of SIDES) b.side(i, -5.4, 115.3, -5.4, 5.4, 116.6, 5.4, style(TEX.GRATE, [0.8, 0.7, 0.4], 0, 0.6, 1))
    // the flame
    const lick = [[2.2, 115.3], [2.9, 117.4], [3.1, 119.6], [2.5, 122.4], [1.6, 125.2], [0.8, 127.6], [0.06, 129.8]]
    b.loft(lick.map(([r, y], k) => Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + k * 0.22
      const q = r * (1 + 0.16 * Math.sin(a * 5))
      return [Math.cos(a) * q + Math.sin(k * 0.9) * 0.3, y, Math.sin(a) * q]
    })), () => GOLD, 0.5)
    b.box(-0.15, 129.7, -0.15, 0.15, 130.4, 0.15, style(TEX.PLATE, [1, 0.08, 0.05], 8), Infinity, true)
  },

  istana(b, B, rng, level) {
    const white = [0.98, 0.98, 0.96]
    const main = [-21, -15, 21, 7]
    const s = MARBLE()
    walls(b, main, 1.2, 11.6, TEX.COLONIAL, white, { kv: 10.4, tile: 7, unit: 3.5, seg: 5 })
    band(b, main, 0, 1.2, 0.15, s)
    band(b, main, 11.6, 12.4, 0.5, s)
    // balustrade and the low grey roof behind it
    for (const i of SIDES) b.side(i, -21.2, 12.4, -15.2, 21.2, 13.6, 7.2, s, 5)
    hip(b, [-18, -12, 18, 4], 12.8, 3.2, style(TEX.TILES, [0.36, 0.36, 0.38], 0, 0.3, 2.4), 0.6)
    for (const k of [-1, 1]) {
      const wing = [k > 0 ? 21 : -41, -12, k > 0 ? 41 : -21, 5]
      walls(b, wing, 0.8, 7.6, TEX.COLONIAL, white, { kv: 6.8, seg: 5 })
      band(b, wing, 0, 0.8, 0.12, s)
      band(b, wing, 7.6, 8.2, 0.4, s)
      flat(b, wing, 8.25, GREY)
    }
    b.box(-13, 0, 7, 13, 1.2, 12.2, s, 4)
    for (let i = 0; i < 5; i++) b.box(-9, 0, 12.2, 9, 1 - i * 0.2, 12.6 + i * 0.42, s, 5)
    for (let i = 0; i < 6; i++) column(b, (i / 5 - 0.5) * 22, 11.3, 1.2, 10.4, 0.6, s, level === 3 ? 6 : 14)
    b.box(-13, 10.4, 7, 13, 12.4, 12.3, s, 5, true)
    b.box(-13.3, 12.4, 6.6, 13.3, 12.7, 12.6, s, 5, true)
    if (level === 3) return
    flag(b, 0, 12.7, 9, 8, 3)
    flag(b, 0, 0, 16.4, 16, 4.2)
    for (let x = -40; x <= 40; x += 8) if (Math.abs(x) > 12) b.cyl(x, 0, 12, 0.3, 0.9, s, { sides: 9, r1: 0.5 })
  },

  negara(b, B, rng, level) {
    const r = [-29, -10, 29, 6]
    const s = MARBLE()
    walls(b, r, 0.6, 9.6, TEX.COLONIAL, [0.98, 0.98, 0.96], { kv: 9, tile: 7, unit: 3.5 })
    band(b, r, 0, 0.6, 0.12, s)
    band(b, r, 9.6, 10.3, 0.5, s)
    hip(b, r, 10.3, 3.4, TILE, 0.4)
    b.box(-18, 0, 6, 18, 0.6, 9.4, s, 4)
    for (let i = 0; i < 8; i++) column(b, (i / 7 - 0.5) * 34, 8.6, 0.6, 9, 0.42, s, level === 3 ? 6 : 12)
    b.box(-18, 9, 6, 18, 10.3, 9.4, s, 5, true)
  },

  istiqlal(b, B, rng, level) {
    const s = MARBLE(1, 5)
    const hall = [-26, -18, 18, 18]
    for (const i of SIDES) b.side(i, -25, 0, -17, 17, 22, 17, style(TEX.PAINT, [0.1, 0.13, 0.14], 0, 0.9, 6), 6)
    // tall square pillars all around, open slots between them
    const post = (x, z) => b.box(x - 0.75, 0, z - 0.75, x + 0.75, 22, z + 0.75, s, level === 3 ? 22 : 7)
    for (let x = hall[0] + 0.75; x <= hall[2]; x += 4.24) for (const z of [hall[1] + 0.75, hall[3] - 0.75]) post(x, z)
    for (let z = hall[1] + 5; z < hall[3] - 3; z += 4.3) for (const x of [hall[0] + 0.75, hall[2] - 0.75]) post(x, z)
    for (const y of [5.2, 10.6, 16]) band(b, hall, y, y + 1, -0.25, s)
    band(b, hall, 21.6, 24.4, 0.6, s)
    flat(b, hall, 24.5, GREY)
    b.cyl(-4, 24.4, 0, 14.4, 27.4, s, { sides: 28, caps: false })
    const y = dome(b, -4, 27.4, 0, 14.2, style(TEX.MARBLE, WHITE, 0, 0.75, 5), { h: 13.6, sides: level === 3 ? 14 : 28, rows: 7 })
    b.cyl(-4, y - 0.2, 0, 0.16, y + 4.4, IRON, { sides: 6 })
    b.at(-4, y + 4.6, 0, { rz: 0.5 }, () => { for (let i = 0; i < 9; i++) { const a = (i / 11) * Math.PI * 2; b.rod([Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0], [Math.cos(a + 0.56) * 1.3, Math.sin(a + 0.56) * 1.3, 0], 0.16, style(TEX.PIPE, [0.9, 0.9, 0.9], 0, 1, 1, { m: 0.7 }), 4) } })
    // forecourt with its arcade
    const wing = [20, -19, 26, 3]
    for (let z = -18; z <= 2; z += 4) for (const x of [20.4, 25.6]) b.box(x - 0.4, 0, z - 0.4, x + 0.4, 8, z + 0.4, s, 4)
    b.box(wing[0], 8, wing[1], wing[2], 9.4, wing[3], s, 5, true)
    b.box(20.6, 0, -18.4, 25.2, 7.6, 2.4, style(TEX.PAINT, [0.16, 0.18, 0.18], 0, 0.8, 5), 5)
    // the one minaret, pierced from top to bottom
    b.cyl(23, 0, 14, 2.5, 60, style(TEX.GRATE, [0.98, 0.97, 0.94], 0, 0.5, 2.6), { sides: 14, rows: level === 3 ? 1 : 8, caps: false })
    for (const h of [0, 15, 30, 45, 59]) b.cyl(23, h, 14, 2.75, h + 1.1, s, { sides: 14 })
    b.cyl(23, 60, 14, 1.2, 62, s, { sides: 10 })
    b.cyl(23, 62, 14, 0.9, 88, style(TEX.PIPE, [0.85, 0.86, 0.88], 0, 0.9, 1, { m: 0.6 }), { sides: 8, r1: 0.05 })
  },

  katedral(b, B, rng, level) {
    const stone = style(TEX.CONCRETE, [0.6, 0.56, 0.5], 0, 0.3, 3)
    const wall = (r, y1, y0 = 0) => {
      for (const i of SIDES) b.side(i, r[0], y0, r[1], r[2], y1, r[3], stone, 4)
    }
    const slate = style(TEX.ROOF, [0.62, 0.64, 0.7], 0, 0.4, 3)
    const nave = [-7, -21, 7, 14]
    wall(nave, 15)
    b.at(0, 0, 0, { ry: Math.PI / 2 }, () => {
      b.slope([[-14, 15, 7.6], [21, 15, 7.6], [21, 24, 0], [-14, 24, 0]], slate)
      b.slope([[21, 15, -7.6], [-14, 15, -7.6], [-14, 24, 0], [21, 24, 0]], slate)
    })
    b.poly([[-7.4, 15, 14], [7.4, 15, 14], [0, 24, 14]], stone, [0, 0, 1])
    b.poly([[7.4, 15, -21], [-7.4, 15, -21], [0, 24, -21]], stone, [0, 0, -1])
    const cross = [-12, -10, 12, -3]
    wall(cross, 14)
    b.slope([[-12, 14, -2.6], [12, 14, -2.6], [12, 20, -6.5], [-12, 20, -6.5]], slate)
    b.slope([[12, 14, -10.4], [-12, 14, -10.4], [-12, 20, -6.5], [12, 20, -6.5]], slate)
    for (const [x, n] of [[12, 1], [-12, -1]]) b.poly([[x, 14, -2.6], [x, 14, -10.4], [x, 20, -6.5]], stone, [n, 0, 0])
    const glass = style(TEX.PAINT, [0.05, 0.07, 0.12], 0, 0.95, 4)
    // lancet windows
    if (level < 3) for (let z = -19; z < 13; z += 4) for (const x of [-7.06, 7.06]) if (z > -2 || z < -11) {
      const n = [Math.sign(x), 0, 0]
      b.poly([[x, 4, z], [x, 4, z + 1.6], [x, 10, z + 1.6], [x, 11.8, z + 0.8], [x, 10, z]], glass, n)
      b.box(x - 0.5, 0, z + 2.4, x + 0.5, 12, z + 3.2, stone, 6)
    }
    b.at(0, 12.6, 14.06, { rx: Math.PI / 2 }, () => b.cyl(0, 0, 0, 2.6, 0.12, glass, { sides: 16 }))
    b.at(0, 12.6, 14.04, { rx: Math.PI / 2 }, () => b.cyl(0, 0, 0, 3.1, 0.1, TRIM, { sides: 16 }))
    b.poly([[-1.7, 0, 14.08], [1.7, 0, 14.08], [1.7, 4.4, 14.08], [0, 6.4, 14.08], [-1.7, 4.4, 14.08]], style(TEX.WOOD, [0.42, 0.3, 0.2]), [0, 0, 1])
    const lace = style(TEX.GRATE, [0.92, 0.93, 0.92], 0, 0.5, 1.3)
    for (const x of [-7.4, 7.4]) {
      wall([x - 3, 14 - 0.2, x + 3, 20], 25)
      b.box(x - 3.3, 25, 13.6, x + 3.3, 25.8, 20.2, TRIM, 4, true)
      for (const y of [6, 13, 19]) b.poly([[x - 0.9, y, 20.05], [x + 0.9, y, 20.05], [x + 0.9, y + 3, 20.05], [x, y + 4.2, 20.05], [x - 0.9, y + 3, 20.05]], glass, [0, 0, 1])
      // openwork iron spires
      b.cyl(x, 25.8, 16.9, 2.4, 34, lace, { sides: 8, caps: false, rows: 2 })
      b.cyl(x, 34, 16.9, 2.1, 58, lace, { sides: 8, r1: 0.08, caps: false, rows: 4 })
      for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.cyl(x + a * 2.6, 25.8, 16.9 + c * 2.6, 0.4, 32, lace, { sides: 5, r1: 0.04, caps: false })
      b.box(x - 0.6, 59, 16.85, x + 0.6, 59.15, 16.95, IRON, Infinity, true)
      b.box(x - 0.07, 57.6, 16.83, x + 0.07, 60.2, 16.97, IRON, Infinity, true)
    }
    b.cyl(0, 20, -6.5, 1.5, 26, lace, { sides: 8, caps: false })
    b.cyl(0, 26, -6.5, 1.5, 38, lace, { sides: 8, r1: 0.06, caps: false })
  },

  banteng(b, B, rng, level) {
    b.box(-4.4, 0, -4.4, 4.4, 1, 4.4, MARBLE(0.8), 4)
    for (const [w, d] of [[1.7, 0.6], [0.6, 1.7]]) b.box(-w, 1, -d, w, 22, d, style(TEX.CONCRETE, [0.8, 0.78, 0.74], 0, 0.3), 7)
    b.box(-2.4, 22, -2.4, 2.4, 22.8, 2.4, TRIM, 4, true)
    figure(b, 0, 22.8, 0, 3.4)
  },

  balaikota(b, B, rng, level) {
    const s = style(TEX.PLASTER, WHITE, 0, 0.3)
    const main = [-16, -9, 16, 9]
    walls(b, main, 0.6, 8.4, TEX.COLONIAL, WHITE, { kv: 7.8, tile: 7, unit: 3.5 })
    band(b, main, 0, 0.6, 0.12, PALE)
    band(b, main, 8.1, 8.6, 0.5)
    hip(b, main, 8.6, 6.4, TILE, 1.4)
    for (const k of [-1, 1]) {
      const r = [k * 23.5 - 7, -9, k * 23.5 + 7, 5]
      walls(b, r, 0.4, 6.6, TEX.COLONIAL, WHITE, { kv: 6.6 })
      band(b, r, 6.4, 6.8, 0.4)
      hip(b, r, 6.8, 4, TILE, 1)
    }
    portico(b, 7.6, 9, 6.6, 5.6, level === 3 ? 2 : 4, s, 0.34)
    b.box(-8.4, 6.2, 9, 8.4, 6.5, 16, TRIM, 5, true)
    // lace along the edge of the canopy
    if (level < 3) for (let x = -8.2; x < 8.2; x += 0.5) b.poly([[x, 5.6, 16.02], [x + 0.5, 5.6, 16.02], [x + 0.25, 5.2, 16.02]], TRIM, [0, 0, 1])
    if (level < 3) {
      b.cyl(0, 0, 23, 4.4, 0.6, MARBLE(0.9), { sides: 20, caps: false })
      b.cyl(0, 0, 23, 4, 0.4, POOL, { sides: 20 })
      b.cyl(0, 0.3, 23, 0.4, 2.2, MARBLE(0.9), { sides: 8, r1: 1.4 })
      flag(b, 12, 0, 18, 13, 3)
    }
    // the office tower behind
    const block = [-22, -53, 6, -27]
    walls(b, block, 0, 9, TEX.OFFICE, WHITE, {})
    band(b, block, 8.6, 9.6, 0.5)
    walls(b, block, 9.6, 72, TEX.GRID, [0.95, 0.95, 0.93], { seg: 9 })
    for (let y = 18; y < 72; y += 9) band(b, block, y, y + 0.8, 0.35, style(TEX.PLATE, [0.18, 0.2, 0.22], 0, 0.6))
    band(b, block, 72, 73.4, 0.7)
    walls(b, [-18, -49, 2, -31], 73.4, 81, TEX.GRID, [0.95, 0.95, 0.93], {})
    flat(b, block, 73.5, GREY)
    band(b, [-18, -49, 2, -31], 81, 82, 0.4)
    flat(b, [-18, -49, 2, -31], 82.05, GREY)
  },

  walikota(b, B, rng, level) {
    const r = rectOf(B)
    walls(b, r, 0, 9, TEX.COLONIAL, WHITE, { kv: 9, tile: 7, unit: 3.5 })
    walls(b, r, 9, 27, TEX.GRID, WHITE, {})
    for (const y of [9, 27]) band(b, r, y - 0.4, y + 0.5, 0.8)
    flat(b, r, 27.55, GREY)
    hip(b, [-12, -8, 12, 8], 27.5, 6, TILE, 2)
    // gigi balang, the toothed eaves of a betawi house
    if (level < 3) for (const y of [8.6, 26.6]) for (let x = r[0]; x < r[2]; x += 0.7) b.poly([[x, y, r[3] + 0.82], [x + 0.7, y, r[3] + 0.82], [x + 0.35, y - 0.8, r[3] + 0.82]], style(TEX.PAINT, [0.14, 0.42, 0.16], 0, 0.5, 2), [0, 0, 1])
    portico(b, 8, r[3], 6, 5.4, 4)
    hip(b, [-8.2, r[3], 8.2, r[3] + 6.2], 6, 2.6, TILE, 0.7)
    board(b, -8, 8, 9.7, 11.6, r[3] + 0.9, 'Kantor Wali Kota')
    if (level < 3) flag(b, 14, 0, r[3] + 7, 12, 2.6)
  },

  dpr(b, B, rng, level) {
    const s = MARBLE(1, 5)
    const low = [-48, -24, 48, 16]
    walls(b, low, 1, 8, TEX.GRID, WHITE, { kv: 7 })
    band(b, low, 0, 1, 0.3, GREY)
    band(b, low, 7.8, 9.2, 1.6, s)
    flat(b, [-49.6, -25.6, 49.6, 17.6], 9.25, GREY)
    // two green shells leaning on one spine
    const shell = style(TEX.PLATE, [0.16, 0.36, 0.24], 0, 0.5, 4, { m: 0.25 })
    const [n, m] = level === 3 ? [6, 4] : [14, 8]
    const rings = []
    for (let j = 0; j <= m; j++) {
      const v = (j / m) * 2 - 1
      const ring = []
      for (let i = 0; i <= n; i++) {
        const u = (i / n) * 2 - 1
        const reach = Math.sqrt(Math.max(0, 1 - v * v * 0.92))
        const x = u * 40 * reach
        const rise = Math.max(0, 1 - (Math.abs(x) / 41) ** 2) * (1 - (v * v) ** 1.4)
        // each half climbs towards the middle and dips at the spine
        const dip = 1 - 0.24 * Math.exp(-((Math.abs(x) / 4.5) ** 2))
        ring.push([x, 9.6 + 15.5 * Math.sqrt(rise) * dip, -4 + v * 19])
      }
      rings.push(ring)
    }
    b.loft(rings.reverse(), () => shell, 0.5)
    b.loft([-19.4, -12, -4, 4, 11, 15.6].map((z) => {
      const t = Math.max(0, 1 - ((z + 4) / 21) ** 2)
      const y = 10 + 17 * Math.sqrt(t)
      return [[2.1, y - 2.4, z], [1.3, y + 0.8, z], [-1.3, y + 0.8, z], [-2.1, y - 2.4, z]]
    }), () => s, 0.6)
    // the wide stairs in the middle of the front
    for (let i = 0; i < 8; i++) b.box(-15, 0, 16, 15, 1.6 - i * 0.2, 19 + i * 0.7, s, 5)
    b.box(-17, 5.2, 15.6, 17, 6, 21, s, 5, true)
    for (let i = 0; i < 6; i++) b.box((i / 5 - 0.5) * 31 - 0.4, 0, 19.8, (i / 5 - 0.5) * 31 + 0.4, 5.2, 20.6, s, 5)
    const tower = [49, -48, 67, -4]
    walls(b, tower, 0, 58, TEX.GRID, WHITE, { seg: 9 })
    band(b, tower, 57, 59, 0.5, s)
    flat(b, tower, 59.05, GREY)
    const slab = [-67, -40, -49, -8]
    walls(b, slab, 0, 34, TEX.GRID, WHITE, { seg: 9 })
    band(b, slab, 33, 35, 0.5, s)
    flat(b, slab, 35.05, GREY)
    if (level < 3) flag(b, 0, 0, 28, 20, 5)
  },

  gbk(b, B, rng, level) {
    const n = level === 3 ? 24 : 60
    const at = (i, a, c, y) => {
      const t = (i / n) * Math.PI * 2
      return [Math.cos(t) * a, y, Math.sin(t) * c]
    }
    const s = style(TEX.CONCRETE, [0.86, 0.85, 0.82], 0, 0.3, 4)
    const roof = style(TEX.PLATE, [0.82, 0.84, 0.86], 0, 0.6, 4)
    for (let i = 0; i < n; i++) {
      const gate = i % (n / 4) === 0 || i % (n / 4) === n / 4 - 1
      const quad = (a, c, y0, a1, c1, y1, look) => b.poly([at(i + 1, a, c, y0), at(i, a, c, y0), at(i, a1, c1, y1), at(i + 1, a1, c1, y1)], look)
      if (!gate) quad(28.6, 36.6, 0, 29.6, 37.6, 14, style(TEX.GRID, WHITE, 0, 0.4, 6))
      else quad(28.9, 36.9, 5, 29.6, 37.6, 14, s)
      // terraces inside
      for (const [a, y0, a1, y1, c] of [[18, 1.2, 22, 5.6, [0.5, 0.07, 0.05]], [22, 5.6, 28, 13, [0.6, 0.58, 0.55]]]) if (!gate || y0 > 5) b.poly([at(i, a, a + 8, y0), at(i + 1, a, a + 8, y0), at(i + 1, a1, a1 + 8, y1), at(i, a1, a1 + 8, y1)], style(TEX.CONCRETE, c, 0, 0.3, 2))
      if (!gate) b.poly([at(i, 18, 26, 0), at(i + 1, 18, 26, 0), at(i + 1, 18, 26, 1.2), at(i, 18, 26, 1.2)], s)
      // the ring roof, temu gelang
      b.poly([at(i, 21, 29, 19.5), at(i + 1, 21, 29, 19.5), at(i + 1, 32, 40, 16.4), at(i, 32, 40, 16.4)].reverse(), roof)
      b.poly([at(i, 21, 29, 19.3), at(i + 1, 21, 29, 19.3), at(i + 1, 32, 40, 16.2), at(i, 32, 40, 16.2)], { ...roof, c: shade(roof.c, 0.5) })
      if (level < 3 && i % 3 === 0) b.rod(at(i, 29.4, 37.4, 13), at(i, 31.6, 39.6, 16.4), 0.16, IRON, 4)
    }
    b.at(0, 0.03, 0, { s: 1 }, () => {
      b.poly(Array.from({ length: 20 }, (_, i) => { const t = -(i / 20) * Math.PI * 2; return [Math.cos(t) * 18, 0, Math.sin(t) * 26] }), style(TEX.PAINT, [0.42, 0.12, 0.08], 0, 0.2, 4), [0, 1, 0])
      flat(b, [-10.5, -17, 10.5, 17], 0.02, LAWN)
      if (level < 3) for (const r of [[-10, -16, 10, -15.88], [-10, 15.88, 10, 16], [-10, -16, -9.88, 16], [9.88, -16, 10, 16], [-10, -0.06, 10, 0.06]]) flat(b, r, 0.04, style(TEX.PLATE, [0.8, 0.8, 0.78]))
    })
  },

  // the welcome monument in its pool
  selamat(b, B, rng, level) {
    const sides = level === 3 ? 12 : 28
    b.cyl(0, 0, 0, 9, 0.55, MARBLE(0.85, 3), { sides, caps: false })
    b.cyl(0, 0, 0, 8.6, 0.5, MARBLE(0.75, 3), { sides, caps: false })
    b.cyl(0, 0, 0, 8.7, 0.34, POOL, { sides })
    b.cyl(0, 0.3, 0, 3.6, 1, MARBLE(0.9, 3), { sides: 16 })
    const dark = style(TEX.MARBLE, [0.13, 0.14, 0.15], 0, 0.9, 3)
    for (const x of [-1.6, 1.6]) b.box(x - 0.55, 1, -0.75, x + 0.55, 11, 0.75, dark, 4)
    b.box(-3, 11, -1.4, 3, 11.6, 1.4, dark, 4, true)
    figure(b, -0.9, 11.6, 0, 2.4, 0.15)
    b.at(0.9, 11.6, 0, { s: 1 }, () => figure(b, 0, 0, 0, 2.2, -0.15))
    if (level === 3) return
    // broken fountain nozzles around the rim
    for (let i = 0; i < 16; i++) b.cyl(Math.cos((i / 16) * 6.283) * 7.4, 0.3, Math.sin((i / 16) * 6.283) * 7.4, 0.07, 0.8, IRON, { sides: 5 })
  },

  // arjuna's chariot pulled by a row of horses
  arjuna(b, B, rng, level) {
    b.box(-10, 0, -3.4, 10, 1.1, 3.4, MARBLE(0.75, 3), 4)
    b.box(-9.4, 1.1, -2.8, 9.4, 1.6, 2.8, MARBLE(0.6, 3), 4)
    const s = style(TEX.PLATE, [0.42, 0.38, 0.3], 0, 0.6, 2, { m: 0.4 })
    if (level === 3) return b.box(-8, 1.6, -1.4, 8, 4.4, 1.4, s)
    for (let i = 0; i < 6; i++) {
      const [x, z, up] = [-7.6 + i * 1.9, i % 2 ? 1 : -1, 0.5 + (5 - i) * 0.16]
      b.at(x, 2.7 + up, z, { rz: -0.18 }, () => {
        b.at(0.9, 0, 0, { rz: Math.PI / 2 }, () => b.cyl(0, 0, 0, 0.4, 1.9, s, { sides: 8, r1: 0.45 }))
        b.rod([-0.9, 0.2, 0], [-1.6, 1.3, 0], 0.24, s, 6)
        b.box(-2.1, 1.1, -0.16, -1.35, 1.5, 0.16, s, Infinity, true)
        for (const [a, c, t] of [[-0.8, -0.2, -0.7], [-0.8, 0.2, -1.1], [0.8, -0.2, 0.5], [0.8, 0.2, 0.2]]) b.rod([a, -0.2, c], [a + t, -1.6, c], 0.1, s, 5)
        b.rod([0.95, 0.1, 0], [1.6, -0.6, 0], 0.08, s, 4)
      })
    }
    b.box(5, 2.2, -1.1, 8.4, 3.2, 1.1, s, 3, true)
    for (const z of [-1.3, 1.3]) b.at(6.8, 2.7, z, { rx: Math.PI / 2 }, () => b.cyl(0, -0.1, 0, 1.1, 0.1, s, { sides: 14 }))
    figure(b, 5.6, 3.2, 0.3, 1.7, -Math.PI / 2)
    figure(b, 7.4, 3.2, -0.3, 1.5, -Math.PI / 2, 0)
  },

  tani(b, B, rng, level) {
    b.box(-1.7, 0, -1.7, 1.7, 5.4, 1.7, GREY, 3)
    b.box(-1.9, 5, -1.9, 1.9, 5.4, 1.9, TRIM, 3, true)
    figure(b, 0.4, 5.4, 0, 2, 0.2)
    figure(b, -0.7, 5.4, 0.2, 1.7, -0.2, 0)
  },

  museum(b, B, rng, level) {
    const r = [-20, -15, 20, 9]
    const s = MARBLE()
    walls(b, r, 0.8, 7.8, TEX.COLONIAL, WHITE, { kv: 7 })
    band(b, r, 0, 0.8, 0.15, s)
    band(b, r, 7.8, 8.8, 0.4, s)
    hip(b, r, 8.8, 3, TILE, 0.2)
    b.box(-9, 0, 9, 9, 0.8, 12.6, s, 4)
    for (let i = 0; i < 6; i++) column(b, (i / 5 - 0.5) * 14, 11.5, 0.8, 7, 0.45, s, level === 3 ? 6 : 12)
    b.box(-8.6, 7, 9, 8.6, 8, 12.4, s, 4, true)
    b.poly([[-8.8, 8, 12.45], [8.8, 8, 12.45], [0, 11, 12.45]], s, [0, 0, 1])
    b.slope([[8.8, 8, 12.5], [8.8, 8, 4], [0, 11, 4], [0, 11, 12.5]], TILE)
    b.slope([[-8.8, 8, 4], [-8.8, 8, 12.5], [0, 11, 12.5], [0, 11, 4]], TILE)
    // the bronze elephant
    b.box(-1.4, 0, 20, 1.4, 1.5, 22, MARBLE(0.8), 3)
    b.blob(0, 2.7, 21, 0.95, 0.7, BRONZE, createRng(5), 0.05, 8, 5)
    b.blob(-1.05, 3, 21, 0.45, 0.45, BRONZE, createRng(6), 0.05, 7, 4)
    b.rod([-1.4, 3, 21], [-1.75, 1.9, 21], 0.12, BRONZE, 5)
    for (const x of [-0.55, 0.55]) for (const z of [20.7, 21.3]) b.cyl(x, 1.5, z, 0.2, 2.5, BRONZE, { sides: 6, caps: false })
    board(b, -3, 3, 7.15, 7.8, 12.5, B.name, 0.2)
  },

  pasar(b, B, rng, level) {
    const r = rectOf(B)
    const [w, h] = [B.w / 2, 17]
    const tint = rng.pick([[0.9, 0.84, 0.66], [0.72, 0.84, 0.74], [0.86, 0.72, 0.6]])
    walls(b, r, 0, 4.6, TEX.SHOP, WHITE, { tile: 9, unit: 4.5, kv: 4.6, seed: rng.next(), seg: 4 })
    walls(b, r, 4.6, h, TEX.RUKO, tint, { tile: 9, unit: 4.5, kv: 8.2, seed: rng.next() })
    for (const y of [4.4, 8.6, 12.8, h - 0.2]) band(b, r, y, y + 0.5, 0.5)
    b.side(SIDE.TOP, r[0], h + 0.02, r[1], r[2], h + 0.02, r[3], style(TEX.ASPHALT, WHITE, 0, 0.6, 6), 6)
    for (const i of SIDES) b.side(i, r[0], h, r[1], r[2], h + 1.1, r[3], style(TEX.PLASTER, tint, 0, 0.3), 6)
    // green minang-style crest over the entrance
    for (const k of [-1, 0, 1]) hip(b, [k * w * 0.55 - 4, r[3] - 5, k * w * 0.55 + 4, r[3] + 1], h + 1.1, 3.4, style(TEX.TILES, [0.16, 0.42, 0.3], 0, 0.3, 2.4), 0.5)
    b.box(-w + 1, 3.6, r[3], w - 1, 3.9, r[3] + 2.6, TRIM, 6, true)
    board(b, -11, 11, 13.6, 16, r[3] + 0.6, B.name, 0.7)
    if (level === 3) return
    for (let x = -w + 1; x < w - 2; x += rng.range(2.6, 3.6)) {
      const cloth = style(TEX.PLATE, rng.pick([[0.08, 0.24, 0.6], [0.72, 0.36, 0.05], [0.5, 0.06, 0.06], [0.6, 0.6, 0.56]]), 0, 0.15, 2)
      b.sheet([[x, 2.1, r[3] + 3.8], [x + 2.4, 2.1, r[3] + 3.8], [x + 2.4, 2.9, r[3] + 1.2], [x, 2.9, r[3] + 1.2]], cloth)
    }
  },

  mall(b, B, rng, level) {
    const r = rectOf(B)
    const h = 26
    const clad = style(TEX.PLATE, rng.pick([[0.72, 0.68, 0.6], [0.6, 0.64, 0.68], [0.75, 0.72, 0.7]]), 0, 0.5, 4)
    walls(b, r, 0, 5, TEX.SHOP, WHITE, { tile: 9, unit: 4.5, kv: 5, seed: rng.next(), seg: 4 })
    for (const i of SIDES) b.side(i, r[0], 5, r[1], r[2], h, r[3], clad, 6)
    band(b, r, 4.8, 5.4, 0.6)
    band(b, r, h - 0.6, h + 0.8, 0.25)
    flat(b, r, h + 0.8, GREY)
    // glass atrium
    const g = [-9, r[3] - 4, 9, r[3] + 2.4]
    walls(b, g, 0, h - 3, TEX.OFFICE, WHITE, { seed: rng.next() })
    band(b, g, h - 3, h - 2.2, 0.4)
    flat(b, g, h - 2.15, GREY)
    board(b, -8.6, 8.6, h - 6, h - 3.9, r[3] + 2.6, B.name, 0.9)
    for (const k of [-1, 1]) {
      const x = k * (B.w / 4 + 4)
      b.box(x - 4.6, 9.8, r[3], x + 4.6, 18.6, r[3] + 0.2, style(TEX.PLATE, [0.2, 0.2, 0.2]), Infinity, true)
      b.picture(SIDE.SOUTH, x - 4.4, 10, r[3], x + 4.4, 18.4, r[3] + 0.22, style(TEX.BOARD, WHITE, 0.2, 0.4), BOARDS, rng.int(0, 7))
    }
    if (level < 3) for (let i = 0; i < 5; i++) b.box(-w(B, i), h + 0.8, -4, -w(B, i) + 3, h + 2.6, -1, style(TEX.TECH, [0.7, 0.7, 0.68]), 3)
  },

  // white grid slab with a blue glass sail on top
  wisma46(b, B, rng, level) {
    const r = [-17, -17, 17, 17]
    walls(b, r, 0, 13, TEX.OFFICE, WHITE, {})
    band(b, r, 12.6, 14, 0.4, MARBLE())
    flat(b, r, 14.05, GREY)
    const core = [-11, -11, 11, 8]
    walls(b, core, 14, 176, TEX.GRID, WHITE, { seg: 18 })
    walls(b, [-7, 8, 7, 11], 14, 160, TEX.OFFICE, WHITE, { seg: 18, sides: [SIDE.EAST, SIDE.WEST, SIDE.SOUTH] })
    flat(b, core, 176, GREY)
    const glass = style(TEX.OFFICE, WHITE, 0, 0.4, 6)
    const n = level === 3 ? 5 : 12
    for (let i = 0; i < n; i++) {
      const at = (t) => [8 + 3.4 - 20 * t * t, 160 + 44 * t]
      const [[z0, y0], [z1, y1]] = [at(i / n), at((i + 1) / n)]
      b.poly([[-7, y0, z0], [7, y0, z0], [7, y1, z1], [-7, y1, z1]], glass)
      for (const x of [-7, 7]) b.poly([[x, y0, z0], [x, y1, z1], [x, y1, -11], [x, y0, -11]], glass, [Math.sign(x), 0, 0])
    }
    b.poly([[7, 176, -11], [-7, 176, -11], [-7, 204, -11], [7, 204, -11]], glass)
    b.cyl(0, 200, -9.5, 0.7, 246, style(TEX.PIPE, [0.8, 0.8, 0.82], 0, 0.8, 1), { sides: 6, r1: 0.08 })
    b.box(-0.4, 245, -9.9, 0.4, 246, -9.1, style(TEX.PLATE, [1, 0.08, 0.05], 8), Infinity, true)
  },

  sarinah(b, B, rng, level) {
    const r = [-17, -15, 17, 15]
    walls(b, r, 0, 5, TEX.SHOP, WHITE, { tile: 9, unit: 4.5, kv: 5, seg: 4 })
    walls(b, r, 5, 18, TEX.OFFICE, WHITE, {})
    band(b, r, 17.6, 18.6, 0.5)
    flat(b, r, 18.65, GREY)
    const t = [-10, -11, 10, 7]
    walls(b, t, 18, 58, TEX.GRID, [0.9, 0.88, 0.82], { seg: 8 })
    band(b, t, 58, 59, 0.4)
    flat(b, t, 59.05, GREY)
    b.box(-10, 4.4, 15, 10, 5, 19, TRIM, 5, true)
    board(b, -9, 9, 12.4, 14.8, 15.2, 'Sarinah', 0.7)
  },

  hospital(b, B, rng, level) {
    const r = [-B.w / 2, -B.d / 2, B.w / 2, B.d * 0.26]
    walls(b, r, 0, 24, TEX.GRID, [0.92, 0.95, 0.94], { seed: rng.next() })
    for (const y of [3.9, 12, 18]) band(b, r, y, y + 0.5, 0.3, style(TEX.PAINT, [0.1, 0.42, 0.36], 0, 0.5, 2))
    band(b, r, 23.6, 24.8, 0.2)
    flat(b, r, 24.85, GREY)
    b.box(-7, 3.7, r[3], 7, 4.3, B.d / 2 + 0.4, TRIM, 5, true)
    for (let i = 0; i < 4; i++) b.cyl((i / 3 - 0.5) * 12, 0, B.d / 2 - 0.5, 0.22, 3.7, PALE, { sides: 8, caps: false })
    for (const [w, h] of [[0.7, 2.4], [2.4, 0.7]]) b.box(-w, 20.5 - h, r[3], w, 20.5 + h, r[3] + 0.3, style(TEX.PLATE, [0.85, 0.05, 0.04], 1.4), Infinity, true)
    board(b, -5, 5, 4.6, 5.8, r[3] + 0.3, 'Rumah Sakit', 0.8)
  },

  masjid(b, B, rng, level) {
    const r = [-9, -11, 9, 7]
    const s = MARBLE(1, 3)
    walls(b, r, 0, 8, TEX.COLONIAL, WHITE, { kv: 8, tile: 7, unit: 3.5 })
    band(b, r, 7.8, 8.6, 0.6, s)
    flat(b, r, 8.62, GREY)
    b.cyl(0, 8.6, -2, 6, 10.4, s, { sides: 20, caps: false })
    const y = dome(b, 0, 10.4, -2, 6.1, style(TEX.PAINT, [0.1, 0.4, 0.3], 0, 0.7, 3), { h: 6.4, sides: level === 3 ? 10 : 20, rows: 6 })
    b.cyl(0, y - 0.1, -2, 0.08, y + 2, GOLD, { sides: 5 })
    b.cyl(10.4, 0, 9.6, 1.25, 20, s, { sides: 10, r1: 1, caps: false, rows: 3 })
    b.cyl(10.4, 20, 9.6, 1.7, 20.6, s, { sides: 10 })
    b.cyl(10.4, 20.6, 9.6, 0.9, 23.4, s, { sides: 8 })
    dome(b, 10.4, 23.4, 9.6, 1, style(TEX.PAINT, [0.1, 0.4, 0.3], 0, 0.7, 3), { h: 2, sides: 8, rows: 3 })
    portico(b, 5, 7, 3, 4.4, 4, s, 0.22)
  },

  station(b, B, rng, level) {
    const w = B.w / 2
    if (B.up) {
      // gambir: lime green columns, red-brown roofs above the raised tracks
      const lime = style(TEX.PAINT, [0.36, 0.52, 0.08], 0, 0.5, 2)
      const top = DECK_Y + 6.4
      flat(b, [-w, -8.5, w, 8.5], 0.02, style(TEX.MARBLE, [0.7, 0.68, 0.64], 0, 0.6, 2))
      for (const z of [-8, 8]) for (let i = 0; i < 7; i++) b.box((i / 6 - 0.5) * (B.w - 6) - 0.35, 0, z - 0.35, (i / 6 - 0.5) * (B.w - 6) + 0.35, top, z + 0.35, lime, 5)
      for (const [z0, z1] of [[-8.5, -4.5], [4.5, 8.5]]) {
        b.box(-w, DECK_Y - 0.6, z0, w, DECK_Y + 1, z1, style(TEX.CONCRETE, [0.84, 0.83, 0.8], 0, 0.3, 3), 6, true)
        for (const z of [z0 < 0 ? z0 : z1 - 0.1]) b.box(-w, DECK_Y + 1, z, w, DECK_Y + 2, z + 0.1, lime, 6, true)
      }
      for (const [a, c] of [[-w, -w / 3], [-w / 3, w / 3], [w / 3, w]]) hip(b, [a + 0.5, -9, c - 0.5, 9], top, 5.4, style(TEX.TILES, [0.42, 0.2, 0.14], 0, 0.3, 2.4), 1.2, 3)
      for (const x of [-w + 4, w - 4]) {
        walls(b, [x - 4, -14.5, x + 4, -8.5], 0, 4, TEX.OFFICE, WHITE, { kv: 4 })
        flat(b, [x - 4, -14.5, x + 4, -8.5], 4.02, GREY)
      }
      board(b, -8, 8, 4.4, 6.3, 8.65, B.name, 0.7)
      board(b, -8, 8, 4.4, 6.3, -8.55, B.name, 0.7, SIDE.NORTH)
      return
    }
    // the long white hall beside the tracks and a roof over each platform
    const hall = [-B.w * 0.3, -19, B.w * 0.3, -10]
    walls(b, hall, 0, 7.4, TEX.COLONIAL, WHITE, { kv: 7.4, tile: 7, unit: 3.5 })
    band(b, hall, 7.2, 8, 0.5)
    hip(b, hall, 8, 2.6, TILE, 0.4)
    walls(b, [-5, -20.4, 5, -18.6], 0, 8.4, TEX.OFFICE, WHITE, { kv: 8.4 })
    band(b, [-5, -20.4, 5, -18.6], 8.4, 9.2, 0.2)
    board(b, -4.8, 4.8, 6.6, 7.8, -20.4, B.name, 0.7, SIDE.NORTH)
    board(b, -4.8, 4.8, 5.4, 6.6, -9.9, B.name, 0.7)
    for (const k of [-1, 1]) {
      const [z0, z1] = k < 0 ? [-10, -4.2] : [4.2, 8.4]
      flat(b, [-w, z0, w, z1], 0.03, style(TEX.PAVING, [0.86, 0.84, 0.8], 0, 0.4, 2))
      flat(b, [-w, k * 4.5 - 0.15, w, k * 4.5 + 0.15], 0.045, style(TEX.PLATE, [0.72, 0.5, 0.05]))
      for (let i = 0; i < 8; i++) b.box((i / 7 - 0.5) * (B.w - 4) - 0.13, 0, k * 6.6 - 0.13, (i / 7 - 0.5) * (B.w - 4) + 0.13, 4.2, k * 6.6 + 0.13, IRON)
      const roof = style(TEX.ZINC, [0.62, 0.3, 0.24], 0, 0.5, 2)
      b.sheet([[-w, 4.1, k * 6.6 + 2.4], [w, 4.1, k * 6.6 + 2.4], [w, 4.6, k * 6.6], [-w, 4.6, k * 6.6]], roof)
      b.sheet([[w, 4.1, k * 6.6 - 2.4], [-w, 4.1, k * 6.6 - 2.4], [-w, 4.6, k * 6.6], [w, 4.6, k * 6.6]], roof)
    }
  },
}
const w = (B, i) => (i - 2) * (B.w / 6)

export const isLandmark = (t) => t in draw
export function drawLandmark(b, B, x, z, level) {
  b.at(B.x - x, 0, B.z - z, { ry: B.yaw }, () => draw[B.t](b, B, createRng(B.seed), level))
}
