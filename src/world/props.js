import { createRng } from '../core/rng.js'
import { ROUTES, SIDE, TEX, shade, style } from '../procedural/GeoBuilder.js'
import { drawCar } from '../procedural/vehicles.js'
import { IRON, TRIM, WHITE, board, container, pot, rubble } from './buildings.js'
import { WALL_H, labels, roadIndex } from './city.js'
import { CHUNK_M, CURB } from './grid.js'

const BARK = style(TEX.WOOD, [0.5, 0.44, 0.38], 0, 0.1, 1.2)
const WIRE = style(TEX.PIPE, [0.05, 0.05, 0.055], 0, 0.3, 1)
const STEEL = style(TEX.PIPE, [0.5, 0.54, 0.5], 0, 0.4, 1)
const GREENS = [[0.62, 0.8, 0.5], [0.5, 0.7, 0.42], [0.72, 0.84, 0.5], [0.56, 0.72, 0.5]]
const cloth = (c) => style(TEX.PLATE, c, 0, 0.15, 2)

function palm(b, rng, royal, level) {
  const h = royal ? rng.range(7.5, 9) : rng.range(6, 9)
  const [lx, lz] = royal ? [0, 0] : [rng.range(-1.1, 1.1), rng.range(-1.1, 1.1)]
  const bark = royal ? style(TEX.CONCRETE, [0.66, 0.64, 0.58], 0, 0.1, 1.4) : BARK
  let last = [0, 0, 0]
  for (let i = 1; i <= 3; i++) {
    const t = i / 3
    const to = [lx * t * t, h * t, lz * t * t]
    b.rod(last, to, 0.2 - i * 0.025, bark, 6)
    last = to
  }
  const leaf = style(TEX.LEAF, rng.pick(GREENS), 0, 0.3, 1.5)
  const n = level === 2 ? 6 : 10
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng.range(-0.2, 0.2)
    const [c, s, len, drop] = [Math.cos(a), Math.sin(a), rng.range(2.3, 3), rng.range(0.5, 1.9)]
    const at = (r, y, o) => [last[0] + c * r - s * o, last[1] + y, last[2] + s * r + c * o]
    b.sheet([at(0, 0, -0.08), at(len * 0.5, 0.65, -0.42), at(len * 0.5, 0.65, 0.42), at(0, 0, 0.08)], leaf)
    b.sheet([at(len * 0.5, 0.65, -0.42), at(len, 0.7 - drop, -0.06), at(len, 0.7 - drop, 0.06), at(len * 0.5, 0.65, 0.42)], leaf)
  }
  if (!royal && level < 2) for (let i = 0; i < 4; i++) b.blob(last[0] + Math.cos(i * 1.6) * 0.3, last[1] - 0.25, last[2] + Math.sin(i * 1.6) * 0.3, 0.17, 0.2, style(TEX.PAINT, [0.3, 0.4, 0.1], 0, 0.4, 1), rng, 0.1, 5, 3)
}
function tree(b, rng, level) {
  const h = rng.range(2.6, 3.6)
  const size = rng.range(1.7, 2.7)
  b.cyl(0, 0, 0, 0.22, h, BARK, { r1: 0.15, sides: 7, caps: false, rows: 2 })
  const leaf = style(TEX.LEAF, rng.pick(GREENS), 0, 0.25, 1.5)
  const n = level === 2 ? 2 : 4
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng.next()
    const r = i ? size * rng.range(0.4, 0.75) : 0
    const at = [Math.cos(a) * r, h + size * (i ? rng.range(0.1, 0.7) : 0.75), Math.sin(a) * r]
    if (level < 2) b.rod([0, h - 0.5, 0], [at[0] * 0.8, at[1], at[2] * 0.8], 0.07, BARK, 4)
    b.blob(at[0], at[1], at[2], size * rng.range(0.6, 0.85), size * rng.range(0.42, 0.6), { ...leaf, c: shade(leaf.c, rng.range(0.82, 1.05)) }, rng, 0.17, 8, 5)
  }
}

const draw = {
  tree: (b, p, rng, level) => (p.palm ? palm(b, rng, p.royal, level) : tree(b, rng, level)),
  car: (b, p) => drawCar(b, p.kind, p.c),
  bench(b) {
    for (const x of [-0.65, 0.65]) b.box(x - 0.06, 0, -0.22, x + 0.06, 0.42, 0.22, TRIM)
    b.box(-0.85, 0.42, -0.25, 0.85, 0.48, 0.25, style(TEX.WOOD, [0.7, 0.55, 0.42]), Infinity, true)
  },
  pot: (b, p, rng) => pot(b, 0, 0, rng),
  hydrant(b) {
    const s = style(TEX.PAINT, [0.5, 0.05, 0.04], 0, 0.5, 2)
    b.cyl(0, 0, 0, 0.13, 0.62, s, { sides: 8 })
    b.cyl(0, 0.62, 0, 0.16, 0.8, s, { sides: 8, r1: 0.05 })
    b.box(-0.2, 0.38, -0.06, 0.2, 0.5, 0.06, s, Infinity, true)
  },
  bin(b, p, rng) {
    const s = style(TEX.PAINT, rng.pick([[0.08, 0.34, 0.16], [0.7, 0.45, 0.05], [0.08, 0.2, 0.42]]), 0, 0.5, 2)
    b.cyl(0, 0.1, 0, 0.22, 0.86, s, { sides: 9, r1: 0.28 })
    b.cyl(0, 0.86, 0, 0.31, 0.95, shadeOf(s, 0.7), { sides: 9, r1: 0.2 })
  },
  bags(b, p, rng) {
    for (let i = rng.int(2, 5); i > 0; i--) b.blob(rng.range(-0.45, 0.45), 0.2, rng.range(-0.3, 0.3), rng.range(0.22, 0.32), 0.24, style(TEX.PAINT, rng.pick([[0.022, 0.022, 0.025], [0.5, 0.5, 0.48], [0.4, 0.05, 0.05]]), 0, 0.5, 2), rng, 0.2, 6, 3)
  },
  sign(b, p, rng) {
    b.cyl(0, 0, 0, 0.04, 2.6, STEEL, { sides: 5, caps: false })
    b.box(-0.34, 2, -0.02, 0.34, 2.68, 0.02, style(TEX.PLATE, rng.pick([[0.6, 0.04, 0.04], [0.04, 0.16, 0.45]]), 0.05, 0.4), Infinity, true)
    b.box(-0.2, 2.28, 0.022, 0.2, 2.4, 0.03, style(TEX.PLATE, [0.9, 0.9, 0.88], 0.05))
  },
  motor(b, p, rng) {
    const s = style(TEX.PAINT, rng.pick([[0.5, 0.05, 0.04], [0.05, 0.05, 0.055], [0.06, 0.14, 0.4], [0.6, 0.6, 0.58], [0.1, 0.4, 0.2]]), 0, 0.8, 2)
    const tyre = style(TEX.RUBBER, [0.12, 0.12, 0.125], 0, 0.3, 0.8)
    b.at(0, 0, 0, { rz: 0.12 }, () => {
      for (const z of [-0.62, 0.6]) b.at(-0.05, 0.28, z, { rz: -Math.PI / 2 }, () => b.cyl(0, 0, 0, 0.28, 0.1, tyre, { sides: 10 }))
      b.box(-0.12, 0.34, -0.3, 0.12, 0.62, 0.55, s, Infinity, true)
      b.box(-0.13, 0.62, -0.05, 0.13, 0.76, 0.7, tyre, Infinity, true)
      b.at(0, 0.3, -0.58, { rx: 0.3 }, () => b.box(-0.16, 0, -0.05, 0.16, 0.66, 0.05, s, Infinity, true))
      b.box(-0.32, 0.94, -0.46, 0.32, 0.98, -0.42, IRON, Infinity, true)
      b.box(-0.1, 0.8, -0.56, 0.1, 0.95, -0.42, s, Infinity, true)
    })
  },
  // a cart that used to sell fried rice, and a canvas stall
  cart(b, p, rng) {
    const s = style(TEX.PAINT, rng.pick([[0.08, 0.3, 0.5], [0.55, 0.1, 0.06], [0.12, 0.4, 0.2], [0.7, 0.5, 0.1]]), 0, 0.5, 2)
    b.box(-0.8, 0.45, -0.42, 0.8, 1, 0.42, s, 2, true)
    b.box(-0.75, 1, -0.38, 0.1, 1.5, 0.38, style(TEX.PAINT, [0.1, 0.13, 0.14], 0, 1, 2), Infinity, true)
    for (const x of [-0.78, 0.74]) for (const z of [-0.4, 0.36]) b.box(x, 1, z, x + 0.04, 1.86, z + 0.04, IRON)
    b.sheet([[-0.95, 1.8, 0.62], [0.95, 1.8, 0.62], [0.95, 1.98, 0], [-0.95, 1.98, 0]], cloth(s.c))
    b.sheet([[0.95, 1.8, -0.62], [-0.95, 1.8, -0.62], [-0.95, 1.98, 0], [0.95, 1.98, 0]], cloth(s.c))
    for (const z of [-0.46, 0.4]) b.at(-0.35, 0.32, z, { rx: Math.PI / 2 }, () => b.cyl(0, 0, 0, 0.32, 0.06, style(TEX.RUBBER, [0.12, 0.12, 0.125], 0, 0.3, 0.8), { sides: 10 }))
    b.box(0.55, 0, -0.3, 0.62, 0.45, 0.3, IRON)
  },
  tent(b, p, rng) {
    const s = cloth(rng.pick([[0.08, 0.24, 0.6], [0.72, 0.36, 0.05], [0.6, 0.6, 0.56], [0.5, 0.06, 0.06]]))
    for (const x of [-1.7, 1.7]) for (const z of [-1, 0.9]) b.box(x - 0.03, 0, z - 0.03, x + 0.03, 2.2, z + 0.03, IRON)
    b.sheet([[-1.9, 2.05, 1.3], [1.9, 2.05, 1.3], [1.9, 2.5, 0], [-1.9, 2.5, 0]], s)
    b.sheet([[1.9, 2.05, -1.2], [-1.9, 2.05, -1.2], [-1.9, 2.5, 0], [1.9, 2.5, 0]], s)
    b.sheet([[-1.7, 0.7, -1], [1.7, 0.7, -1], [1.7, 2.1, -1], [-1.7, 2.1, -1]], s)
    b.box(-1.4, 0.72, -0.2, 1.4, 0.78, 0.5, style(TEX.WOOD, [0.75, 0.62, 0.5]), Infinity, true)
    for (const x of [-1.3, 1.2]) b.box(x, 0, -0.1, x + 0.08, 0.72, 0.4, IRON)
    b.box(-1.2, 0.42, 0.75, 1.2, 0.46, 1, style(TEX.WOOD, [0.6, 0.45, 0.35]), Infinity, true)
  },
  signal(b, p) {
    b.cyl(0, 0, 0, 0.1, 6, STEEL, { sides: 6 })
    // the arm reaches over the lanes of those who drive towards it
    b.box(0, 5.7, -0.05, p.arm, 5.8, 0.05, STEEL, Infinity, true)
    for (const x of [0.02, p.arm]) {
      b.box(x - 0.16, 4.7, -0.14, x + 0.16, 5.65, 0.14, style(TEX.PLATE, [0.05, 0.05, 0.055], 0, 0.4), Infinity, true)
      ;[[1, 0.1, 0.05], [1, 0.6, 0.08], [0.1, 0.9, 0.4]].forEach((c, k) => b.box(x - 0.1, 5.38 - k * 0.29, 0.14, x + 0.1, 5.58 - k * 0.29, 0.16, style(TEX.PLATE, c, k === 1 ? 2.6 : 0.12, 0.2)))
    }
  },
  gantry(b, p, rng, level, L) {
    const [wx, wz] = [p.x + L.cx * CHUNK_M, p.z + L.cz * CHUNK_M]
    b.cyl(0, 0, 0, 0.17, 7.2, STEEL, { sides: 8 })
    for (const y of [6.1, 7]) b.box(0, y, -0.07, 8, y + 0.12, 0.07, STEEL, 4, true)
    b.box(1.9, 5.1, 0.08, 7.9, 7.6, 0.14, style(TEX.PLATE, [0.5, 0.52, 0.5]), Infinity, true)
    // names the area that lies ahead
    let [best, least] = [0, Infinity]
    ROUTE_AT.forEach((name, i) => {
      const l = labels.find((o) => o.name === name)
      const [dx, dz] = [l.x - wx, l.z - wz]
      const d = Math.hypot(dx, dz)
      const off = d * (1.6 - (dx * p.dir[0] + dz * p.dir[1]) / (d || 1))
      if (d > 160 && off < least) [least, best] = [off, i]
    })
    b.picture(SIDE.SOUTH, 2, 5.2, 0, 7.8, 7.5, 0.15, style(TEX.ROUTE, WHITE, 0.16, 0.4), ROUTES, best)
  },
  crossing(b, p) {
    const red = style(TEX.PLATE, [0.7, 0.05, 0.04], 0.1, 0.4)
    b.box(-0.2, 0, -0.2, 0.2, 1.1, 0.2, style(TEX.PLATE, [0.7, 0.5, 0.05]))
    b.cyl(0, 1.1, 0, 0.05, 3.2, STEEL, { sides: 5 })
    for (const s of [-0.7, 0.7]) b.at(0, 2.9, 0.06, { rz: s }, () => b.box(-0.6, -0.07, -0.02, 0.6, 0.07, 0.02, style(TEX.PLATE, [0.9, 0.9, 0.88]), Infinity, true))
    for (const x of [-0.28, 0.28]) b.box(x - 0.13, 2.2, 0.05, x + 0.13, 2.46, 0.12, style(TEX.PLATE, [1, 0.1, 0.05], 1.6))
    // the barrier froze half way
    b.at(0, 1.05, 0.25, { rz: 0.62 }, () => {
      for (let x = 0; x < p.arm - 0.4; x += 1) b.box(x, -0.05, -0.03, x + 1, 0.05, 0.03, Math.round(x) % 2 ? red : style(TEX.PLATE, [0.9, 0.9, 0.88]), Infinity, true)
    })
  },
  gapura(b, p, rng) {
    const s = style(TEX.PLASTER, rng.pick([[0.9, 0.86, 0.76], [0.72, 0.84, 0.74], [0.9, 0.72, 0.6]]), 0, 0.3)
    const red = style(TEX.PLATE, [0.7, 0.04, 0.04], 0, 0.3)
    for (const x of [-p.half, p.half]) {
      b.box(x - 0.32, 0, -0.32, x + 0.32, 3.9, 0.32, s, 3)
      b.box(x - 0.4, 3.9, -0.4, x + 0.4, 4.1, 0.4, TRIM, Infinity, true)
      b.box(x - 0.33, 1.2, -0.33, x + 0.33, 1.9, 0.33, red)
    }
    b.box(-p.half, 3.5, -0.18, p.half, 4.5, 0.18, s, 3, true)
    const text = rng.pick(['Dirgahayu RI ke-81', 'Selamat datang'])
    board(b, -p.half + 0.4, p.half - 0.4, 3.65, 4.35, 0.2, text, 0)
    board(b, -p.half + 0.4, p.half - 0.4, 3.65, 4.35, -0.1, text, 0, SIDE.NORTH)
    // bunting between the houses
    for (let k = 1; k < 3; k++) {
      const z = -k * 2.4
      b.rod([-p.half, 4.3, z], [p.half, 4.3, z], 0.01, WIRE, 3)
      for (let x = -p.half + 0.2; x < p.half; x += 0.36) b.sheet([[x, 4.3, z], [x + 0.14, 3.98, z], [x + 0.28, 4.3, z]], Math.round(x / 0.36) % 2 ? red : cloth([0.9, 0.9, 0.88]))
    }
  },
  wires(b, p, rng, level) {
    const [dx, dz] = [p.to[0] - p.x, p.to[1] - p.z]
    const len = Math.hypot(dx, dz)
    const steps = level ? 4 : 7
    for (let i = 0; i < (level ? Math.min(2, p.n) : p.n); i++) {
      const [y, sag, o] = [p.y - (i % 3) * 0.34 - rng.next() * 0.2, 0.5 + rng.next() * 0.7, (i % 2) * 0.22]
      let last = null
      for (let k = 0; k <= steps; k++) {
        const t = k / steps
        const at = [dx * t - (dz / len) * o, y - Math.sin(t * Math.PI) * sag, dz * t + (dx / len) * o]
        if (last) b.rod(last, at, 0.017, WIRE, 3)
        last = at
      }
    }
    b.cyl(0, 0, 0, 0.13, p.y + 0.4, style(TEX.CONCRETE, [0.66, 0.65, 0.62], 0, 0.2, 2), { sides: 6, r1: 0.09 })
    b.box(-0.5, p.y - 0.1, -0.04, 0.5, p.y, 0.04, IRON, Infinity, true)
    if (rng.chance(0.3)) b.cyl(0.32, p.y - 1.5, 0, 0.24, p.y - 0.7, style(TEX.PLATE, [0.4, 0.42, 0.42]), { sides: 8 })
  },
  catenary(b, p) {
    for (const x of [-p.half, p.half]) b.box(x - 0.1, 0, -0.1, x + 0.1, 6.5, 0.1, STEEL, 4)
    b.box(-p.half, 6.2, -0.08, p.half, 6.4, 0.08, STEEL, 4, true)
    for (const x of [-1.9, 1.9]) b.box(x - 0.02, 5.4, -0.02, x + 0.02, 6.2, 0.02, IRON)
  },
  pier(b, p) {
    const s = style(TEX.CONCRETE, [0.8, 0.79, 0.76], 0, 0.3, 3)
    b.box(-p.d, 0, -p.w, p.d, p.h - 2.4, p.w, s, 3)
    b.loft([[p.w, p.h - 2.6], [p.wide * 0.72, p.h - 1.45]].map(([k, y]) => [[-p.d, y, k], [-p.d, y, -k], [p.d, y, -k], [p.d, y, k], [-p.d, y, k]]), () => s, 0.8)
    b.box(-p.d - 0.05, 0.4, -p.w - 0.05, p.d + 0.05, 1.3, p.w + 0.05, style(TEX.HAZARD, [0.8, 0.8, 0.8]), 3, true)
  },
}
const shadeOf = (s, k) => ({ ...s, c: shade(s.c, k) })
// same order as the pictures on the route signs
export const ROUTE_AT = ['Gambir', 'Senen', 'Tanah Abang', 'Kemayoran', 'Menteng', 'Gelora', 'Cempaka Putih', 'Pasar Baru']

export function drawProp(b, L, p, level) {
  const make = draw[p.t]
  if (!make) return
  const low = p.t === 'car' && roadIndex.dist(p.x + L.cx * CHUNK_M, p.z + L.cz * CHUNK_M) < 0 ? -CURB : 0
  b.at(p.x, low, p.z, { ry: p.yaw }, () => make(b, p, createRng(p.s), level, L))
}

const CONTAINERS = [[0.52, 0.16, 0.11], [0.12, 0.25, 0.38], [0.55, 0.38, 0.1], [0.22, 0.32, 0.24], [0.48, 0.48, 0.47]]
// barricades of the current epoch
export function drawBlock(b, B, x, z) {
  const rng = createRng(B.seed)
  b.at(B.x - x, -CURB, B.z - z, { ry: B.yaw }, () => {
    if (B.kind === 'container') {
      container(b, B.w / 2, B.h, B.d / 2, rng.pick(CONTAINERS))
      if (rng.chance(0.4)) rubble(b, 0, B.d / 2 + 0.8, rng, 5)
      return
    }
    const s = style(TEX.CONCRETE, [0.82, 0.8, 0.76], 0, 0.3, 3)
    b.loft([[0.34, 0], [0.32, 0.25], [0.14, 0.55], [0.1, 1]].map(([k, y]) => [[-1.5, y, k], [-1.5, y, -k], [1.5, y, -k], [1.5, y, k], [-1.5, y, k]]), () => s, 0.6)
    b.box(-1.5, 0.99, -0.1, 1.5, 1, 0.1, s)
    b.box(-1.5, 0.62, 0.13, 1.5, 0.8, 0.15, style(TEX.HAZARD), Infinity, true)
  })
}
// quarantine wall, camp fence and the gates of the camp
export function drawWall(b, B, x, z, level) {
  const [w, h] = [B.w / 2, B.h]
  b.at(B.x - x, 0, B.z - z, { ry: B.yaw }, () => {
    const wire = (y) => level < 2 && [0.25, 0.5].forEach((k) => b.box(-w, y + k, -0.015, w, y + k + 0.03, 0.015, IRON, Infinity, true))
    if (B.t === 'wall') {
      const s = B.gate ? style(TEX.CONTAINER, [0.4, 0.44, 0.48], 0, 0.45, 2.4) : style(TEX.CONCRETE, [0.72, 0.71, 0.68], 0, 0.3, 3)
      b.box(-w, 0, -0.18, w, h, 0.18, s, 3)
      for (const k of [-w, 0]) b.box(k, 0, -0.32, k + 0.4, h + 0.15, 0.32, style(TEX.CONCRETE, [0.6, 0.59, 0.57], 0, 0.3), 4)
      b.box(-w, h, -0.26, w, h + 0.22, 0.26, TRIM, 6, true)
      if (B.gate) b.box(-w, 1.6, -0.24, w, 2.4, 0.24, style(TEX.HAZARD), 6, true)
      wire(h + 0.2)
      return
    }
    if (B.t === 'camp') {
      b.box(-w, 0, -0.22, w, 0.5, 0.22, TRIM, 4)
      b.box(-w, 0.5, -0.14, w, h - 0.2, 0.14, style(TEX.CONCRETE, [0.76, 0.75, 0.71], 0, 0.3, 3), 3)
      for (let k = -w; k <= w - 0.3; k += 3) b.box(k, 0, -0.25, k + 0.3, h, 0.25, TRIM, 4)
      b.box(-w, h - 0.2, -0.2, w, h, 0.2, TRIM, 4, true)
      return wire(h)
    }
    // gate: two towers of sandbags and a beam with the name of the camp
    const sand = style(TEX.DIRT, [0.95, 0.88, 0.72], 0, 0.1, 1.4)
    for (const k of [-w, w]) {
      b.box(k - 0.2, 0, -0.2, k + 0.2, 5, 0.2, IRON, 3)
      for (let i = 0; i < 3; i++) b.box(k - 0.9 + i * 0.1, i * 0.32, -0.8 + i * 0.1, k + 0.9 - i * 0.1, i * 0.32 + 0.31, 0.8 - i * 0.1, sand, 2)
    }
    b.box(-w, 4.7, -0.12, w, 4.95, 0.12, IRON, 3, true)
    b.box(-3.2, 4.1, -0.06, 3.2, 5.5, 0.06, style(TEX.PLATE, [0.14, 0.14, 0.15]), Infinity, true)
    board(b, -3.1, 3.1, 4.4, 5.2, 0.08, 'Posko Monas')
    board(b, -3.1, 3.1, 4.4, 5.2, 0.02, 'Posko Monas', 0.5, SIDE.NORTH)
  })
}
export { WALL_H }
