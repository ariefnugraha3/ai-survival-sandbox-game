import { SIGNS, TEX, shade, style } from './GeoBuilder.js'

const GLASS = style(TEX.PAINT, [0.035, 0.042, 0.048], 0, 0.95, 4)
const BLACK = style(TEX.RUBBER, [0.12, 0.12, 0.125], 0, 0.3, 0.8)
const CHROME = style(TEX.PIPE, [0.62, 0.63, 0.65], 0, 1, 1, { m: 0.9 })
const HUB = style(TEX.PIPE, [0.3, 0.3, 0.3], 0, 0.5, 1)
const HOLE = style(TEX.RUBBER, [0.02, 0.02, 0.02], 0, 0, 1)

// z from nose to tail, half widths at sill, belt and roof, heights of sill, belt and top; the mark puts glass after a section
const SEDAN = [
  [-2.32, 0.74, 0.76, 0.66, 0.34, 0.5, 0.56],
  [-2.24, 0.84, 0.86, 0.74, 0.25, 0.6, 0.68],
  [-1.5, 0.88, 0.91, 0.78, 0.22, 0.72, 0.83],
  [-0.78, 0.89, 0.92, 0.78, 0.22, 0.82, 0.94, 'screen'],
  [-0.1, 0.89, 0.92, 0.6, 0.22, 0.88, 1.38, 'side'],
  [0.36, 0.89, 0.92, 0.6, 0.22, 0.9, 1.43],
  [0.45, 0.89, 0.92, 0.6, 0.22, 0.9, 1.43, 'side'],
  [1.02, 0.89, 0.92, 0.59, 0.22, 0.92, 1.38, 'screen'],
  [1.6, 0.88, 0.91, 0.76, 0.24, 0.9, 1],
  [2.2, 0.85, 0.88, 0.75, 0.28, 0.86, 0.95],
  [2.32, 0.78, 0.8, 0.7, 0.36, 0.62, 0.72],
]
const VAN = [
  [-2.5, 0.82, 0.84, 0.72, 0.36, 0.56, 0.64],
  [-2.42, 0.92, 0.94, 0.82, 0.27, 0.72, 0.84],
  [-1.9, 0.95, 0.98, 0.84, 0.26, 0.96, 1.1, 'screen'],
  [-1.15, 0.95, 0.99, 0.8, 0.26, 1.12, 1.98, 'side'],
  [-0.3, 0.95, 0.99, 0.82, 0.26, 1.14, 2.08],
  [2.3, 0.95, 0.99, 0.82, 0.26, 1.14, 2.08],
  [2.48, 0.92, 0.95, 0.76, 0.32, 1.12, 2],
]
// city minibus: short nose, windows all along
const ANGKOT = [
  [-1.92, 0.7, 0.74, 0.66, 0.34, 0.6, 0.7],
  [-1.86, 0.78, 0.82, 0.74, 0.26, 0.8, 0.92, 'screen'],
  [-1.3, 0.8, 0.85, 0.7, 0.25, 0.98, 1.74, 'side'],
  [-0.62, 0.8, 0.85, 0.7, 0.25, 0.98, 1.82],
  [-0.52, 0.8, 0.85, 0.7, 0.25, 0.98, 1.83, 'side'],
  [0.5, 0.8, 0.85, 0.7, 0.25, 0.98, 1.83],
  [0.6, 0.8, 0.85, 0.7, 0.25, 0.98, 1.83, 'side'],
  [1.6, 0.8, 0.85, 0.7, 0.25, 0.98, 1.8],
  [1.92, 0.76, 0.8, 0.66, 0.32, 0.94, 1.72],
]
// three-wheeler with an open cabin
const BAJAJ = [
  [-1.32, 0.24, 0.28, 0.22, 0.4, 0.62, 0.74],
  [-1.1, 0.4, 0.46, 0.4, 0.3, 0.76, 0.96, 'screen'],
  [-0.72, 0.6, 0.64, 0.5, 0.26, 0.86, 1.6, 'open'],
  [0.05, 0.64, 0.68, 0.54, 0.26, 0.84, 1.68, 'open'],
  [0.7, 0.64, 0.68, 0.54, 0.26, 0.84, 1.66],
  [1.3, 0.58, 0.62, 0.48, 0.32, 0.8, 1.5],
]
const PLANS = { van: VAN, angkot: ANGKOT, bajaj: BAJAJ }
const ANGKOT_PAINT = [[0.03, 0.22, 0.42], [0.05, 0.36, 0.14], [0.44, 0.05, 0.04]]

const ring = ([z, w0, w1, w2, y0, y1, y2]) => [
  [-w0 * 0.96, y0, z], [-w0, y0 + 0.12, z], [-w1, y1, z], [-w2, y2, z], [0, y2 + 0.025, z], [w2, y2, z], [w1, y1, z], [w0, y0 + 0.12, z], [w0 * 0.96, y0, z],
]

function wheel(b, x, y, z, r, w, hub = HUB, bare = false) {
  const out = Math.sign(x) || 1
  b.at(x, y, z, { rz: -Math.PI / 2 }, () => {
    b.cyl(0, out > 0 ? w * 0.8 : -w * 0.98, 0, r * 1.25, out > 0 ? w * 0.98 : -w * 0.8, HOLE, { sides: 12 })
    if (bare) return
    b.cyl(0, -w, 0, r, w, BLACK, { sides: 12 })
    b.cyl(0, out > 0 ? w : -w * 1.1, 0, r * 0.58, out > 0 ? w * 1.1 : -w, hub, { sides: 9 })
  })
}
const lamps = (b, x0, x1, y, h, z, tail) => {
  for (const s of [-1, 1]) b.box(Math.min(s * x0, s * x1), y - h / 2, z - 0.035, Math.max(s * x0, s * x1), y + h / 2, z + 0.035, style(TEX.PLATE, tail ? [0.5, 0.03, 0.02] : [0.85, 0.85, 0.8], tail ? 0.1 : 0.06, 1, 1), Infinity, true)
}

function bus(b) {
  const skin = style(TEX.PAINT, [0.04, 0.13, 0.34], 0, 0.75, 4)
  const pale = style(TEX.PAINT, [0.72, 0.74, 0.76], 0, 0.75, 4)
  b.box(-1.25, 0.32, -5.9, 1.25, 1.3, 5.9, skin, 3, true)
  b.box(-1.24, 1.3, -5.86, 1.24, 2.45, 5.88, GLASS, 3, true)
  b.box(-1.25, 2.45, -5.9, 1.25, 3.05, 5.9, pale, 3, true)
  b.box(-1.26, 1.02, -5.7, 1.26, 1.16, 5.7, style(TEX.PLATE, [0.8, 0.42, 0.05], 0, 0.5), 4, true)
  for (const z of [-4.1, -2.3, -0.5, 1.3, 3.1, 4.9]) b.box(-1.26, 1.3, z - 0.07, 1.26, 2.45, z + 0.07, skin, Infinity, true)
  // high doors for the platform in the middle of the road
  for (const x of [-1.27, 1.24]) for (const z of [-3.2, 0.4, 4]) b.box(x, 1.1, z - 0.65, x + 0.03, 2.5, z + 0.65, style(TEX.PLATE, [0.16, 0.18, 0.2], 0, 0.6), Infinity, true)
  b.box(-1, 2.5, -5.93, 1, 2.9, -5.9, style(TEX.PLATE, [1, 0.55, 0.1], 0.5), Infinity, true)
  b.box(-0.9, 3.05, -2.6, 0.9, 3.3, -0.4, pale, 3)
  b.box(-0.9, 3.05, 2, 0.9, 3.3, 4.2, pale, 3)
  lamps(b, 0.75, 1.1, 0.75, 0.24, -5.92)
  lamps(b, 0.95, 1.15, 0.9, 0.5, 5.92, true)
  for (const x of [-1, 1]) for (const z of [-3.9, 3.2]) wheel(b, x * 1.12, 0.48, z, 0.48, 0.15)
}
function truck(b, color) {
  const cab = style(TEX.PAINT, [0.6, 0.42, 0.06], 0, 0.6, 3)
  const wood = style(TEX.WOOD, [0.55, 0.62, 0.42], 0, 0.2, 1.6)
  b.loft([[-3.55, 0.96, 1, 0.92, 0.5, 1.1, 1.3], [-3.5, 1.02, 1.05, 0.95, 0.42, 1.3, 1.5, 'screen'], [-3.05, 1.04, 1.08, 0.92, 0.42, 1.36, 2.3, 'side'], [-2.1, 1.04, 1.08, 0.94, 0.42, 1.36, 2.42], [-1.95, 1.04, 1.08, 0.94, 0.42, 1.36, 2.4]].map(ring), (i, k) => ((i === 1 && (k === 3 || k === 4)) || (i === 2 && (k === 2 || k === 5)) ? GLASS : cab))
  b.poly(ring([-1.95, 1.04, 1.08, 0.94, 0.42, 1.36, 2.4]), cab, [0, 0, 1])
  b.poly(ring([-3.55, 0.96, 1, 0.92, 0.5, 1.1, 1.3]).reverse(), style(TEX.GRATE, [0.4, 0.4, 0.42], 0, 0.5, 0.8), [0, 0, -1])
  lamps(b, 0.6, 0.9, 0.85, 0.24, -3.56)
  b.box(-0.45, 0.5, -3.3, 0.45, 0.85, 3.5, style(TEX.RUST, [0.3, 0.28, 0.27]), 3, true)
  b.box(-1.18, 0.9, -1.75, 1.18, 1.05, 3.58, wood, 3, true)
  for (const x of [-1.18, 1.12]) for (const y of [1.15, 1.6, 2.05]) b.box(x, y, -1.75, x + 0.06, y + 0.34, 3.58, wood, 3, true)
  for (const x of [-1.2, 1.12]) for (const z of [-1.7, 0, 1.7, 3.46]) b.box(x, 1, z, x + 0.08, 2.6, z + 0.1, HUB)
  b.box(-1.12, 1.05, -1.75, 1.12, 2.5, -1.68, wood, 2, true)
  // load under a tarpaulin
  b.loft([[-1.6, 1], [-1.2, 1.9], [0.8, 2.15], [2.8, 1.8], [3.4, 1.05]].map(([z, y]) => [[-1.08, 1, z], [-1, y * 0.86, z], [0, y, z], [1, y * 0.86, z], [1.08, 1, z]]), () => style(TEX.PLATE, shade(color, 1.2), 0, 0.2, 2), 0.4)
  lamps(b, 0.85, 1.1, 0.75, 0.2, 3.58, true)
  for (const x of [-1, 1]) for (const z of [-2.6, 1.6, 2.6]) wheel(b, x * 0.98, 0.46, z, 0.46, z > 0 ? 0.2 : 0.14)
}

// nose towards -z, wheels on y = 0
export function drawCar(b, kind, color) {
  if (kind === 'bus') return bus(b)
  if (kind === 'truck') return truck(b, color)
  const wreck = kind === 'wreck'
  const taxi = kind === 'taxi'
  const van = kind === 'van'
  const [angkot, bajaj] = [kind === 'angkot', kind === 'bajaj']
  const plan = PLANS[kind] ?? SEDAN
  const tint = taxi ? [0.05, 0.22, 0.42] : bajaj ? [0.02, 0.16, 0.42] : angkot ? ANGKOT_PAINT[((color[0] + color[2]) * 97 | 0) % 3] : color
  const paint = wreck ? style(TEX.RUST, [0.5, 0.42, 0.38], 0, 0.25, 1.6) : style(TEX.PAINT, tint, 0, 0.78, 3)
  const glass = wreck ? HOLE : GLASS
  const rings = plan.map(ring)
  const drop = wreck ? -0.16 : 0
  b.at(0, drop, 0, { rz: wreck ? 0.03 : 0 }, () => {
    b.loft(rings, (i, k) => {
      const mark = plan[i][7]
      if (mark === 'screen' && (k === 3 || k === 4)) return glass
      if (mark === 'side' && (k === 2 || k === 5)) return glass
      if (mark === 'open' && (k === 2 || k === 5)) return HOLE
      return paint
    })
    const [first, last] = [rings[0], rings[rings.length - 1]]
    b.poly([...first].reverse(), paint, [0, 0, -1])
    b.poly(last, paint, [0, 0, 1])
    const [z0, z1] = [plan[0][0], plan[plan.length - 1][0]]
    if (bajaj) {
      lamps(b, 0.02, 0.14, 0.6, 0.18, z0)
      lamps(b, 0.4, 0.55, 0.62, 0.14, z1, true)
      b.box(-0.56, 1.69, -0.8, 0.56, 1.74, 1, style(TEX.PLATE, [0.6, 0.42, 0.05], 0, 0.2), Infinity, true)
      b.box(-0.4, 0.95, 1.28, 0.4, 1.3, 1.33, HOLE, Infinity, true)
      return
    }
    const wide = angkot ? 0.76 : 0.84
    const nose = van ? 0.66 : angkot ? 0.68 : 0.55
    b.box(-wide, 0.3, z0 - 0.07, wide, 0.46, z0 + 0.16, BLACK, Infinity, true)
    b.box(-wide, 0.32, z1 - 0.16, wide, van || angkot ? 0.44 : 0.5, z1 + 0.07, BLACK, Infinity, true)
    b.box(-0.4, nose - 0.08, z0 - 0.03, 0.4, nose + 0.06, z0 + 0.1, style(TEX.GRATE, [0.5, 0.5, 0.52], 0, 0.6, 0.5), Infinity, true)
    const [front, back] = wreck ? [HOLE, HOLE] : [style(TEX.PLATE, [0.85, 0.85, 0.8], 0.06, 1, 1), style(TEX.PLATE, [0.5, 0.03, 0.02], 0.1, 0.9, 1)]
    const tall = van || angkot
    for (const s of [-1, 1]) {
      b.box(Math.min(s * 0.46, s * 0.7), nose - 0.06, z0 - 0.035, Math.max(s * 0.46, s * 0.7), nose + 0.08, z0 + 0.14, front, Infinity, true)
      b.box(Math.min(s * 0.5, s * (wide - 0.06)), tall ? 0.8 : 0.62, z1 - 0.12, Math.max(s * 0.5, s * (wide - 0.06)), tall ? 1.1 : 0.78, z1 + (tall ? 0.0 : 0.02), back, Infinity, true)
      const at = van ? -1.5 : angkot ? -1.45 : -0.62
      const side = angkot ? 0.84 : 0.92
      if (!wreck) b.box(s > 0 ? side : -side - 0.16, tall ? 1.12 : 0.88, at, s > 0 ? side + 0.16 : -side, tall ? 1.34 : 1.02, at + 0.1, paint, Infinity, true)
      // door gaps
      for (const z of van ? [-1.2, -0.2] : angkot ? [-1.2, -0.4] : [-0.72, 0.4, 1.2]) b.box(s > 0 ? side - 0.02 : -side - 0.005, 0.3, z, s > 0 ? side + 0.005 : 0.02 - side, tall ? 1.12 : 0.88, z + 0.018, HOLE, Infinity, true)
      if (angkot) b.box(s > 0 ? 0.835 : -0.86, 0.58, -1.2, s > 0 ? 0.86 : -0.835, 0.7, 1.8, style(TEX.PLATE, [0.75, 0.74, 0.7], 0, 0.5), Infinity, true)
    }
    b.box(-0.2, 0.34, z1 + 0.06, 0.2, 0.46, z1 + 0.08, style(TEX.PLATE, [0.04, 0.04, 0.045], 0, 0.4, 1))
    if (taxi) b.box(-0.28, 1.46, 0.1, 0.28, 1.6, 0.28, style(TEX.PLATE, [0.9, 0.9, 0.86], 0.5, 0.3, 1), Infinity, true)
    if (angkot) {
      // the way in stands open
      b.box(-0.862, 0.32, -0.3, -0.83, 1.6, 0.42, HOLE, Infinity, true)
      b.box(-0.5, 1.76, -1.2, 0.5, 1.94, -1.12, style(TEX.PLATE, [0.85, 0.83, 0.75], 0.1), Infinity, true)
    }
    if (van) for (const i of [0, 1]) b.picture(i, -0.965, 1.3, 0.1, 0.965, 1.7, 1.9, style(TEX.SIGN, [0.9, 0.9, 0.9], 0, 0.5), SIGNS, ((color[0] * 97) | 0) % 16)
  })
  if (bajaj) {
    wheel(b, 0, 0.27, -0.98, 0.27, 0.07)
    for (const x of [-1, 1]) wheel(b, x * 0.56, 0.27, 0.85, 0.27, 0.08)
    return
  }
  const [front, rear] = van ? [-1.62, 1.55] : angkot ? [-1.22, 1.2] : [-1.42, 1.38]
  for (const x of [-1, 1]) for (const z of [front, rear]) wheel(b, x * (angkot ? 0.72 : 0.8), 0.33 + drop * 0.5, z, angkot ? 0.29 : 0.32, 0.13, van || angkot ? HUB : CHROME, wreck)
}
