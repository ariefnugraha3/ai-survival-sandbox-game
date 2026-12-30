import { SIGNS, TEX, shade, style } from './GeoBuilder.js'

const GLASS = style(TEX.PAINT, [0.035, 0.042, 0.048], 0, 0.95, 4)
const BLACK = style(TEX.RUBBER, [0.12, 0.12, 0.125], 0, 0.3, 0.8)
const CHROME = style(TEX.PIPE, [0.62, 0.63, 0.65], 0, 1, 1, { m: 0.9 })
const HOLE = style(TEX.RUBBER, [0.02, 0.02, 0.02], 0, 0, 1)

// z from nose to tail, half widths at sill, belt and roof, heights of sill, belt and top; g marks glass after this section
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

const ring = ([z, w0, w1, w2, y0, y1, y2]) => [
  [-w0 * 0.96, y0, z], [-w0, y0 + 0.12, z], [-w1, y1, z], [-w2, y2, z], [0, y2 + 0.025, z], [w2, y2, z], [w1, y1, z], [w0, y0 + 0.12, z], [w0 * 0.96, y0, z],
]

// nose towards -z, wheels on y = 0
export function drawCar(b, kind, color) {
  const wreck = kind === 'wreck'
  const taxi = kind === 'taxi'
  const van = kind === 'van'
  const plan = van ? VAN : SEDAN
  const paint = wreck ? style(TEX.RUST, [0.5, 0.42, 0.38], 0, 0.25, 1.6) : style(TEX.PAINT, taxi ? [0.72, 0.42, 0.035] : color, 0, 0.78, 3)
  const glass = wreck ? HOLE : GLASS
  const rings = plan.map(ring)
  const drop = wreck ? -0.16 : 0
  b.at(0, drop, 0, { rz: wreck ? 0.03 : 0 }, () => {
    b.loft(rings, (i, k) => {
      const mark = plan[i][7]
      if (mark === 'screen' && (k === 3 || k === 4)) return glass
      if (mark === 'side' && (k === 2 || k === 5)) return glass
      return paint
    })
    const [first, last] = [rings[0], rings[rings.length - 1]]
    b.poly([...first].reverse(), paint, [0, 0, -1])
    b.poly(last, paint, [0, 0, 1])
    const [z0, z1] = [plan[0][0], plan[plan.length - 1][0]]
    const nose = van ? 0.66 : 0.55
    b.box(-0.84, 0.3, z0 - 0.07, 0.84, 0.46, z0 + 0.16, BLACK, Infinity, true)
    b.box(-0.84, 0.32, z1 - 0.16, 0.84, van ? 0.44 : 0.5, z1 + 0.07, BLACK, Infinity, true)
    b.box(-0.4, nose - 0.08, z0 - 0.03, 0.4, nose + 0.06, z0 + 0.1, style(TEX.GRATE, [0.5, 0.5, 0.52], 0, 0.6, 0.5), Infinity, true)
    const [front, back] = wreck ? [HOLE, HOLE] : [style(TEX.PLATE, [0.85, 0.85, 0.8], 0.06, 1, 1), style(TEX.PLATE, [0.5, 0.03, 0.02], 0.1, 0.9, 1)]
    for (const s of [-1, 1]) {
      b.box(Math.min(s * 0.46, s * 0.74), nose - 0.06, z0 - 0.035, Math.max(s * 0.46, s * 0.74), nose + 0.08, z0 + 0.14, front, Infinity, true)
      b.box(Math.min(s * 0.5, s * 0.78), van ? 0.8 : 0.62, z1 - 0.12, Math.max(s * 0.5, s * 0.78), van ? 1.1 : 0.78, z1 + (van ? 0.0 : 0.02), back, Infinity, true)
      const at = van ? -1.5 : -0.62
      if (!wreck) b.box(s > 0 ? 0.92 : -1.08, van ? 1.12 : 0.88, at, s > 0 ? 1.08 : -0.92, van ? 1.34 : 1.02, at + 0.1, paint, Infinity, true)
      // door gaps
      for (const z of van ? [-1.2, -0.2] : [-0.72, 0.4, 1.2]) b.box(s > 0 ? 0.9 : -0.925, 0.3, z, s > 0 ? 0.925 : -0.9, van ? 1.12 : 0.88, z + 0.018, HOLE, Infinity, true)
    }
    b.box(-0.2, 0.34, z1 + 0.06, 0.2, 0.46, z1 + 0.08, style(TEX.PLATE, [0.7, 0.68, 0.5], 0, 0.4, 1))
    if (taxi) {
      b.box(-0.32, 1.46, 0.1, 0.32, 1.62, 0.3, style(TEX.PLATE, [0.9, 0.86, 0.7], 0.5, 0.3, 1), Infinity, true)
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.box(s > 0 ? 0.905 : -0.93, 0.66 + (i % 2) * 0.05, -0.7 + i * 0.2, s > 0 ? 0.93 : -0.905, 0.71 + (i % 2) * 0.05, -0.5 + i * 0.2, HOLE)
    }
    if (van) for (const i of [0, 1]) b.picture(i, -0.965, 1.18, 0.1, 0.965, 1.66, 2.1, style(TEX.SIGN, [0.9, 0.9, 0.9], 0, 0.5), SIGNS, 3 + ((color[0] * 97) | 0) % 9)
  })
  const [front, rear] = van ? [-1.62, 1.55] : [-1.42, 1.38]
  for (const x of [-1, 1]) {
    for (const z of [front, rear]) {
      b.at(x * 0.8, 0.33 + drop * 0.5, z, { rz: -Math.PI / 2 }, () => {
        b.cyl(0, x > 0 ? 0.105 : -0.128, 0, 0.4, x > 0 ? 0.128 : -0.105, HOLE, { sides: 12 })
        if (wreck) return
        b.cyl(0, -0.13, 0, 0.32, 0.13, BLACK, { sides: 12 })
        b.cyl(0, x > 0 ? 0.13 : -0.142, 0, 0.19, x > 0 ? 0.142 : -0.13, van ? style(TEX.PIPE, shade([1, 1, 1], 0.3), 0, 0.5, 1) : CHROME, { sides: 9 })
      })
    }
  }
}
