import { GeoBuilder, TEX, shade, style } from './GeoBuilder.js'
import { toGeometry } from './materials.js'

const STEEL = [0.62, 0.65, 0.68]
const DARK = [0.2, 0.21, 0.23]
const YELLOW = [0.95, 0.62, 0.1]
const RED = [1, 0.12, 0.06]
const K = 1.2
const plate = (c, g = 0.6) => style(TEX.PLATE, c, 0, g, K)
const metal = (c = STEEL, g = 0.7) => style(TEX.PIPE, c, 0, g, K)
const tech = (c = [0.8, 0.8, 0.8]) => style(TEX.TECH, c, 0, 0.5, K)
const rust = (c = [0.9, 0.7, 0.6]) => style(TEX.RUST, c, 0, 0.4, K)
const hazard = style(TEX.HAZARD, [1, 1, 1], 0, 0.4, K)
const glow = (c, e = 5) => style(TEX.PLATE, c, e, 0, K)
const rubber = style(TEX.RUBBER, [0.35, 0.35, 0.37], 0, 0.2, 0.5)
const alongX = { rz: -Math.PI / 2 }
const alongZ = { rx: Math.PI / 2 }

const model = (fn) => {
  const b = new GeoBuilder()
  fn(b)
  return () => {
    const g = toGeometry(b.pack())
    g.computeBoundingSphere()
    return g
  }
}

export const lootModels = {
  pile: model((b) => {
    ;[[0, 0.12, 0, 0.8, 0.2, 0.5, 0.2], [0.25, 0.28, 0.1, 0.5, 0.12, 0.35, 0.9], [-0.3, 0.2, 0.2, 0.45, 0.25, 0.2, 2], [0.1, 0.18, -0.3, 0.6, 0.1, 0.25, 1.4]].forEach(([x, y, z, w, h, d, ry], i) => b.at(x, y, z, { ry, rx: 0.2 * (i - 1), rz: 0.15 * i }, () => b.cube(0, 0, 0, w, h, d, i % 2 ? rust() : metal([0.8, 0.78, 0.75]))))
    b.at(-0.1, 0.3, 0, { rz: 1.2, ry: 0.5 }, () => b.cyl(0, -0.4, 0, 0.06, 0.45, metal([0.9, 0.55, 0.35]), { sides: 6 }))
  }),
  crate: model((b) => {
    b.box(-0.55, 0.05, -0.55, 0.55, 1.05, 0.55, style(TEX.CONTAINER, [0.78, 0.6, 0.3], 0, 0.3, 1.1))
    for (const x of [-0.6, 0.5]) for (const z of [-0.6, 0.5]) b.box(x, 0, z, x + 0.1, 1.1, z + 0.1, metal(DARK))
    b.box(-0.6, 0.5, -0.6, 0.6, 0.6, 0.6, hazard, Infinity, true)
    b.box(-0.6, 1.02, -0.6, 0.6, 1.1, 0.6, metal(DARK), Infinity, true)
    b.cube(0, 0.72, 0.58, 0.18, 0.12, 0.06, glow([1, 0.7, 0.2], 3))
  }),
  locker: model((b) => {
    b.box(-0.55, 0, -0.35, 0.55, 2.1, 0.33, plate([0.36, 0.48, 0.52]))
    for (const x of [-0.27, 0.27]) {
      b.cube(x, 1.05, 0.345, 0.5, 1.95, 0.03, plate([0.42, 0.56, 0.6]))
      for (let i = 0; i < 4; i++) b.cube(x, 1.6 + i * 0.07, 0.365, 0.3, 0.025, 0.02, metal(DARK))
      b.cube(x + 0.17, 1.05, 0.38, 0.03, 0.2, 0.03, metal())
    }
    b.cube(0, 1.98, 0.37, 0.24, 0.06, 0.03, glow([0.4, 1, 0.6], 3))
  }),
  panel: model((b) => {
    b.cube(0, 1.45, 0, 0.9, 1.2, 0.2, metal(DARK))
    b.cube(0, 1.45, 0.09, 0.78, 1.06, 0.06, tech())
    for (let i = 0; i < 3; i++) b.at(-0.2 + i * 0.2, 0.85, 0.05, {}, () => b.cyl(0, -0.75, 0, 0.03, 0, style(TEX.PIPE, [1, 0.5, 0.2], 0, 0.7, K), { sides: 5 }))
    b.cube(0.22, 1.85, 0.13, 0.12, 0.05, 0.03, glow([0.2, 1, 0.8], 6))
    b.cube(0.02, 1.85, 0.13, 0.12, 0.05, 0.03, glow(RED, 6))
  }),
  valve: model((b) => {
    b.cyl(0, 0, 0, 0.2, 2.3, metal([0.8, 0.45, 0.3]), { sides: 9 })
    b.cyl(0, 1.05, 0, 0.29, 1.45, rust(), { sides: 9 })
    b.at(0, 1.25, 0.2, alongZ, () => b.cyl(0, 0, 0, 0.05, 0.2, metal(), { sides: 6 }))
    b.at(0, 1.25, 0.42, {}, () => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        b.at(Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0, { rz: a }, () => b.cube(0, 0, 0, 0.06, 0.21, 0.06, plate(RED)))
      }
      b.cube(0, 0, 0, 0.46, 0.05, 0.04, plate(RED))
      b.cube(0, 0, 0, 0.05, 0.46, 0.04, plate(RED))
    })
  }),
  carcass: model((b) => {
    b.at(0, 0.28, 0, { rz: 0.35, ry: 0.4 }, () => {
      b.cyl(0, -0.2, 0, 0.5, 0.2, plate([0.5, 0.52, 0.55]), { sides: 9, r1: 0.36 })
      b.cube(0, 0, 0.42, 0.3, 0.16, 0.12, metal(DARK))
      b.cube(0.05, 0, 0.49, 0.08, 0.08, 0.02, glow(RED, 1.5))
    })
    b.at(0.7, 0.12, 0.2, { ry: 0.8 }, () => b.cube(0, 0, 0, 0.6, 0.14, 0.2, plate([0.5, 0.52, 0.55])))
    b.at(-0.6, 0.1, -0.3, { ry: 2, rx: 0.3 }, () => b.cyl(0, -0.05, 0, 0.26, 0.05, metal(DARK), { sides: 9 }))
    b.at(-0.3, 0.1, 0.55, { ry: 0.3 }, () => b.cube(0, 0, 0, 0.5, 0.06, 0.06, metal([0.9, 0.5, 0.3])))
  }),
  machine: model((b) => {
    b.box(-0.95, 0, -0.6, 0.95, 1.5, 0.5, tech([0.75, 0.78, 0.8]))
    b.box(-0.95, 0, -0.6, 0.95, 0.2, 0.6, hazard)
    b.at(-0.35, 1.05, 0.45, alongZ, () => b.cyl(0, 0, 0, 0.36, 0.2, metal(), { sides: 14 }))
    b.at(-0.35, 1.05, 0.62, alongZ, () => b.cyl(0, 0, 0, 0.24, 0.06, glow([1, 0.45, 0.12], 3), { sides: 14 }))
    b.cube(0.5, 1.1, 0.52, 0.6, 0.5, 0.06, style(TEX.SCREEN, [0.3, 1, 0.8], 2, 0, 0.8))
    b.cyl(-0.5, 1.5, -0.2, 0.18, 1.95, metal([0.8, 0.45, 0.3]), { sides: 8 })
    b.cyl(0.4, 1.5, -0.2, 0.28, 1.8, rust(), { sides: 10 })
  }),
  vault: model((b) => {
    b.box(-0.7, 0, -0.6, 0.7, 1.7, 0.55, plate([0.34, 0.37, 0.42], 0.9))
    b.cube(0, 0.85, 0.57, 1.2, 1.5, 0.08, metal([0.5, 0.54, 0.6], 0.9))
    b.at(0, 0.9, 0.6, alongZ, () => b.cyl(0, 0, 0, 0.26, 0.1, metal([0.9, 0.75, 0.3], 1), { sides: 12 }))
    b.cube(0, 0.9, 0.74, 0.6, 0.06, 0.05, metal([0.9, 0.75, 0.3], 1))
    b.cube(0.42, 1.4, 0.62, 0.16, 0.08, 0.03, glow(RED, 6))
  }),
  coolant: model((b) => {
    b.cyl(0, 0.08, 0, 0.34, 1.2, plate([0.5, 0.9, 0.8], 0.9), { sides: 12 })
    b.cyl(0, 1.2, 0, 0.34, 1.4, metal(), { sides: 12, r1: 0.14 })
    b.cyl(0, 1.4, 0, 0.09, 1.55, metal(DARK), { sides: 8 })
    b.cyl(0, 0.5, 0, 0.35, 0.72, glow([0.15, 1, 0.7], 3.5), { sides: 12, caps: false })
    b.cyl(0, 0, 0, 0.4, 0.1, hazard, { sides: 12 })
  }),
  steeldoor: model((b) => {
    b.cube(0, 1.7, 0, 3, 3.4, 0.24, plate([0.5, 0.52, 0.56], 0.8))
    b.cube(0, 3.8, 0, 3, 0.8, 0.5, plate([0.3, 0.31, 0.34]))
    for (const y of [0.6, 1.7, 2.8]) b.cube(0, y, 0, 2.9, 0.16, 0.34, metal(DARK))
    b.cube(0, 1.7, 0, 0.3, 3.3, 0.36, hazard)
    for (const z of [0.2, -0.2]) b.cube(0.6, 1.4, z, 0.3, 0.2, 0.06, glow(RED, 7))
  }),
  bag: model((b) => {
    b.at(0, 0.25, 0, { ry: 0.4 }, () => {
      b.cube(0, 0, 0, 0.6, 0.45, 0.35, rubber)
      b.cube(0, 0.1, 0.19, 0.4, 0.2, 0.05, rubber)
      b.cube(0, 0.3, 0, 0.1, 0.1, 0.1, glow([0.3, 0.8, 1], 8))
    })
  }),
}

export const robotModels = {
  drone: model((b) => {
    b.cyl(0, -0.16, 0, 0.42, 0.1, plate([0.42, 0.45, 0.5], 0.9), { sides: 12, r1: 0.46 })
    b.cyl(0, 0.1, 0, 0.46, 0.26, plate([0.3, 0.32, 0.36], 0.9), { sides: 12, r1: 0.2 })
    b.cyl(0, -0.3, 0, 0.2, -0.16, metal(DARK), { sides: 10, r1: 0.42 })
    b.cube(0, 0, 0.4, 0.34, 0.18, 0.16, metal(DARK))
    b.cube(0, 0, 0.49, 0.22, 0.09, 0.03, glow(RED, 14))
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      b.at(x * 0.5, 0.05, z * 0.5, { ry: Math.atan2(x, z) }, () => b.cube(0, 0, -0.12, 0.09, 0.07, 0.5, metal([0.5, 0.52, 0.55])))
      b.cyl(x * 0.68, 0, z * 0.68, 0.27, 0.12, plate([0.75, 0.5, 0.12]), { sides: 12, caps: false })
      b.cyl(x * 0.68, 0.05, z * 0.68, 0.24, 0.07, style(TEX.GRATE, [0.5, 0.5, 0.5], 0, 0.3, 0.5), { sides: 12 })
    }
    b.cyl(0.12, -0.5, 0.16, 0.04, -0.2, metal(), { sides: 6 })
    b.cube(0.12, -0.5, 0.22, 0.08, 0.08, 0.3, metal(DARK))
  }),
  sweeper: model((b) => {
    b.box(-0.75, 0.3, -0.85, 0.75, 1.15, 0.6, plate([0.62, 0.46, 0.14], 0.6), Infinity, true)
    b.box(-0.6, 1.15, -0.6, 0.6, 1.45, 0.35, tech())
    for (const x of [-0.86, 0.62]) {
      b.box(x, 0, -0.95, x + 0.24, 0.55, 0.65, rubber)
      for (let z = -0.8; z < 0.6; z += 0.35) b.at(x + 0.12, 0.27, z, alongX, () => b.cyl(0, -0.14, 0, 0.17, 0.14, metal(DARK), { sides: 8 }))
    }
    b.at(0, 0.85, 0.55, { rx: -0.25 }, () => b.cube(0, 0, 0, 1.5, 0.75, 0.14, metal([0.45, 0.47, 0.5], 0.9)))
    b.cube(0, 0.9, 0.64, 1.4, 0.12, 0.08, hazard)
    b.cube(0, 1.62, 0.1, 0.5, 0.3, 0.4, plate(DARK))
    b.cube(0, 1.64, 0.31, 0.4, 0.09, 0.03, glow([1, 0.45, 0.05], 14))
    for (const x of [-0.95, 0.95]) b.at(x, 0.9, 0.45, { rx: 0.5 }, () => b.cube(0, 0, 0.1, 0.16, 0.16, 0.8, metal()))
    b.cube(0, 0.75, -0.9, 0.8, 0.5, 0.14, metal(DARK))
    b.cube(0, 0.75, -0.98, 0.55, 0.3, 0.05, glow([0.2, 0.9, 1], 8))
    b.cyl(0.4, 1.45, -0.4, 0.07, 2, metal([0.8, 0.45, 0.3]), { sides: 6 })
  }),
  brush: model((b) => {
    b.at(-0.9, 0, 0, alongX, () => {
      b.cyl(0, 0, 0, 0.16, 1.8, metal(DARK), { sides: 8 })
      for (let i = 0; i < 6; i++) b.at(0, 0.9, 0, { ry: (i / 6) * Math.PI * 2 }, () => b.cube(0, 0, 0.24, 0.05, 1.7, 0.2, i % 2 ? hazard : metal(STEEL)))
    })
  }),
  arm: model((b) => {
    b.cyl(0, 0, 0, 0.55, 0.5, plate(YELLOW), { sides: 12 })
    b.cube(0, 0.75, 0.2, 0.5, 0.7, 0.6, plate(YELLOW))
    b.at(0, 1, 0.3, { rx: 0.1 }, () => b.cube(0, 0, 1.6, 0.32, 0.36, 3.3, plate(YELLOW)))
    b.cube(0, 0.75, 3.5, 0.5, 0.5, 0.5, metal(DARK))
    b.at(0, 0.2, 3.7, {}, () => {
      b.cube(0, 0, 0, 0.24, 0.8, 0.24, metal())
      for (const x of [-0.24, 0.24]) b.cube(x, -0.45, 0, 0.08, 0.4, 0.26, metal(DARK))
    })
    b.cube(0, 1.22, 1.9, 0.1, 0.06, 2.4, glow([1, 0.3, 0.05], 3))
  }),
}

const bars = (b) => {
  for (let x = -0.8; x <= 0.81; x += 0.4) b.cube(x, 1.6, 0, 0.05, 1.3, 0.05, metal(DARK))
}

export const buildingModels = {
  floor: model((b) => {
    b.box(-1.5, -0.1, -1.5, 1.5, 0.14, 1.5, style(TEX.FLOOR, [0.8, 0.82, 0.85], 0, 0.7), Infinity, true)
    b.box(-1.5, -0.12, -1.5, 1.5, 0.1, -1.4, hazard, Infinity, true)
    b.box(-1.5, -0.12, 1.4, 1.5, 0.1, 1.5, hazard, Infinity, true)
  }),
  wall: model((b) => {
    b.cube(0, 1.5, 0, 3, 3, 0.16, style(TEX.PANEL, [0.75, 0.78, 0.82], 0, 0.6))
    for (const x of [-1.42, 0, 1.42]) b.cube(x, 1.5, 0, 0.14, 3, 0.26, metal([0.45, 0.47, 0.5]))
    for (const y of [0.08, 2.92]) b.cube(0, y, 0, 3, 0.16, 0.26, rust())
  }),
  doorframe: model((b) => {
    for (const x of [-1.125, 1.125]) b.cube(x, 1.5, 0, 0.75, 3, 0.18, style(TEX.PANEL, [0.75, 0.78, 0.82], 0, 0.6))
    b.cube(0, 2.75, 0, 1.5, 0.5, 0.18, style(TEX.PANEL, [0.75, 0.78, 0.82], 0, 0.6))
    for (const x of [-0.79, 0.79]) b.cube(x, 1.25, 0, 0.08, 2.5, 0.28, hazard)
    b.cube(0, 2.54, 0, 1.6, 0.08, 0.28, hazard)
  }),
  doorleaf: model((b) => {
    b.cube(0, 1.25, 0, 1.5, 2.5, 0.1, plate([0.7, 0.5, 0.25], 0.7))
    for (const y of [0.5, 1.25, 2]) b.cube(0, y, 0, 1.4, 0.1, 0.16, metal(DARK))
    for (const z of [0.08, -0.08]) b.cube(0.5, 1.15, z, 0.18, 0.12, 0.05, glow([0.2, 1, 0.5], 4))
  }),
  window: model((b) => {
    const s = style(TEX.PANEL, [0.75, 0.78, 0.82], 0, 0.6)
    b.cube(0, 0.5, 0, 3, 1, 0.16, s)
    b.cube(0, 2.6, 0, 3, 0.8, 0.16, s)
    for (const x of [-1.25, 1.25]) b.cube(x, 1.6, 0, 0.5, 1.2, 0.16, s)
    b.cube(0, 1, 0, 2.1, 0.08, 0.3, hazard)
    b.cube(0, 2.2, 0, 2.1, 0.08, 0.3, hazard)
    bars(b)
  }),
  stairs: model((b) => {
    for (let i = 0; i < 6; i++) b.box(-1.4, i * 0.5 + 0.38, -1.5 + i * 0.5, 1.4, (i + 1) * 0.5, -1 + i * 0.5, style(TEX.GRATE, [0.8, 0.8, 0.82], 0, 0.4, 1.5), Infinity, true)
    for (const x of [-1.45, 1.35]) b.at(x + 0.05, 1.5, 0, { rx: -Math.PI / 4 }, () => b.cube(0, 0, 0, 0.1, 0.3, 4.1, metal([0.8, 0.55, 0.14])))
  }),
  fence: model((b) => {
    for (const x of [-1.45, 0, 1.45]) b.cube(x, 0.47, 0, 0.09, 0.94, 0.09, metal([0.8, 0.55, 0.14]))
    for (const y of [0.3, 0.6, 0.9]) b.cube(0, y, 0, 3, 0.05, 0.05, metal())
    for (let x = -1.3; x < 1.4; x += 0.26) b.at(x, 0.9, 0, { rz: 0.7 }, () => b.cube(0, 0, 0, 0.03, 0.2, 0.03, metal(STEEL)))
  }),
  turretbase: model((b) => {
    b.cyl(0, 0, 0, 0.6, 0.16, hazard, { sides: 12 })
    b.cyl(0, 0.16, 0, 0.32, 0.95, plate([0.4, 0.42, 0.46]), { sides: 10, r1: 0.2 })
    for (let i = 0; i < 3; i++) b.at(0, 0.3, 0, { ry: (i / 3) * Math.PI * 2 }, () => b.at(0, 0, 0.35, { rx: 0.7 }, () => b.cube(0, 0, 0, 0.1, 0.1, 0.7, metal())))
  }),
  turrethead: model((b) => {
    b.cube(0, 0.1, -0.05, 0.55, 0.42, 0.7, plate(YELLOW, 0.7))
    b.cube(0, 0.36, -0.1, 0.3, 0.12, 0.4, tech())
    for (const x of [-0.16, 0.16]) b.at(x, 0.08, 0.3, alongZ, () => b.cyl(0, 0, 0, 0.055, 0.7, metal(DARK, 0.9), { sides: 7 }))
    b.cube(0, 0.2, 0.31, 0.12, 0.08, 0.03, glow([0.2, 0.9, 1], 10))
    for (const x of [-0.34, 0.34]) b.cube(x, 0.08, -0.05, 0.14, 0.3, 0.4, metal(DARK))
  }),
  workbench: model((b) => {
    b.box(-1.1, 0.85, -0.5, 1.1, 0.98, 0.5, rust([0.9, 0.75, 0.6]), Infinity, true)
    for (const x of [-1.02, 0.9]) for (const z of [-0.44, 0.32]) b.box(x, 0, z, x + 0.12, 0.85, z + 0.12, metal(DARK))
    b.box(-1.1, 0.98, -0.52, 1.1, 2, -0.44, plate([0.4, 0.44, 0.5]))
    b.box(-0.95, 0.2, -0.4, 0.2, 0.7, 0.3, tech())
    b.cube(0.7, 1.15, -0.1, 0.35, 0.32, 0.35, plate(RED))
    b.cube(-0.6, 1.02, 0.1, 0.5, 0.08, 0.3, metal())
    b.cube(0, 1.6, -0.42, 0.7, 0.35, 0.04, style(TEX.SCREEN, [1, 0.7, 0.25], 2.4, 0, 0.8))
    b.cube(0, 2.06, -0.2, 1.8, 0.06, 0.16, glow([1, 0.85, 0.6], 6))
  }),
  generator: model((b) => {
    b.box(-1.15, 0, -0.75, 1.15, 0.25, 0.75, hazard)
    b.box(-1.05, 0.25, -0.6, 0.35, 1.2, 0.6, plate([0.85, 0.45, 0.12], 0.7))
    b.at(-1.1, 0.8, 0, alongX, () => b.cyl(0, 0, 0, 0.45, 0.1, metal(DARK), { sides: 14 }))
    b.at(0.35, 0.75, 0, alongX, () => {
      b.cyl(0, 0, 0, 0.42, 0.65, metal(STEEL), { sides: 14 })
      b.cyl(0, 0.18, 0, 0.44, 0.3, glow([1, 0.55, 0.12], 7), { sides: 14, caps: false })
      b.cyl(0, 0.42, 0, 0.44, 0.52, glow([1, 0.55, 0.12], 7), { sides: 14, caps: false })
    })
    b.cyl(-0.7, 1.2, -0.3, 0.1, 2.1, metal([0.7, 0.4, 0.3]), { sides: 7 })
    b.cube(-0.35, 0.8, 0.62, 0.7, 0.45, 0.05, style(TEX.SCREEN, [0.3, 1, 0.6], 2.6, 0, 0.8))
    b.cyl(0.1, 1.2, 0.2, 0.05, 3.2, metal(DARK), { sides: 6 })
    b.cube(0.1, 3.25, 0.2, 0.7, 0.14, 0.7, glow([1, 0.8, 0.5], 12))
  }),
  emp: model((b) => {
    b.cyl(0, 0, 0, 0.55, 0.1, plate(DARK), { sides: 12 })
    b.cyl(0, 0.1, 0, 0.42, 0.16, glow([0.2, 0.55, 1], 6), { sides: 12, caps: false })
    b.cyl(0, 0.1, 0, 0.16, 0.7, metal([0.9, 0.55, 0.3], 1), { sides: 8, r1: 0.1 })
    for (const y of [0.25, 0.4, 0.55]) b.cyl(0, y, 0, 0.24, y + 0.05, metal([1, 0.6, 0.3], 1), { sides: 10 })
    b.cyl(0, 0.7, 0, 0.12, 0.84, glow([0.4, 0.75, 1], 10), { sides: 8 })
  }),
  steamtrap: model((b) => {
    b.box(-0.8, 0, -0.8, 0.8, 0.07, 0.8, hazard)
    b.box(-0.6, 0.07, -0.6, 0.6, 0.1, 0.6, style(TEX.GRATE, [0.7, 0.6, 0.55], 0, 0.4, 1))
    for (const [x, z] of [[-0.7, -0.7], [0.7, 0.7]]) b.cyl(x, 0.05, z, 0.09, 0.3, metal([0.8, 0.45, 0.3]), { sides: 7 })
  }),
}

const glove = style(TEX.RUBBER, [0.5, 0.34, 0.2], 0, 0.2, 0.3)
const sleeve = style(TEX.RUBBER, [0.34, 0.32, 0.27], 0, 0.15, 0.3)
const hand = (b, x, y, z, ry = 0, rx = 0.5) =>
  b.at(x, y, z, { ry, rx }, () => {
    b.cube(0, 0, 0, 0.1, 0.11, 0.12, glove)
    b.cube(0, -0.01, -0.07, 0.09, 0.07, 0.05, glove)
    b.cube(0, -0.02, 0.24, 0.12, 0.12, 0.38, sleeve)
  })
const barrel = (b, z, r, len, s = metal(DARK, 0.9), y = 0, x = 0) => b.at(x, y, z, { rx: -Math.PI / 2 }, () => b.cyl(0, 0, 0, r, len, s, { sides: 9 }))
const small = (l, c, e = 0, g = 0.7) => style(l, c, e, g, 0.5)
const gunMetal = small(TEX.PIPE, [0.27, 0.29, 0.33], 0, 1)
const gunSteel = small(TEX.PIPE, [0.6, 0.62, 0.66], 0, 1)
const gunRust = small(TEX.RUST, [0.9, 0.6, 0.45], 0, 0.6)

// view models look down -z with the grip near the origin
export const heldModels = {
  crowbar: model((b) => {
    b.at(0, -0.04, -0.08, { rx: -1.05, rz: 0.35, s: 0.72 }, () => {
      b.cyl(0, -0.2, 0, 0.022, 0.62, small(TEX.PIPE, [0.95, 0.2, 0.14]), { sides: 7 })
      b.at(0, 0.62, 0, { rx: 1 }, () => b.cube(0, 0.06, 0, 0.05, 0.16, 0.03, gunSteel))
      hand(b, 0, -0.08, 0.02, 0, 1.2)
    })
  }),
  welder: model((b) => {
    barrel(b, 0.02, 0.055, 0.34, small(TEX.PLATE, [1, 0.6, 0.12]))
    barrel(b, -0.32, 0.03, 0.2, gunSteel)
    barrel(b, -0.52, 0.018, 0.05, small(TEX.PLATE, [0.4, 0.8, 1], 6))
    b.cube(0, -0.11, 0.02, 0.05, 0.18, 0.07, gunMetal)
    b.at(0.075, 0.01, -0.02, { rx: -Math.PI / 2 }, () => b.cyl(0, 0, 0, 0.032, 0.2, gunRust, { sides: 9 }))
    hand(b, 0, -0.12, 0.03)
  }),
  scanner: model((b) => {
    b.cube(0, 0.04, -0.1, 0.24, 0.17, 0.05, gunMetal)
    b.cube(0, 0.045, -0.072, 0.2, 0.12, 0.01, small(TEX.SCREEN, [0.2, 0.9, 1], 3))
    b.cyl(0.09, 0.12, -0.1, 0.008, 0.32, gunSteel, { sides: 5 })
    b.cube(0.09, 0.33, -0.1, 0.03, 0.03, 0.03, small(TEX.PLATE, [0.2, 0.9, 1], 9))
    hand(b, 0, -0.08, -0.06)
  }),
  pistol: model((b) => {
    b.cube(0, 0.03, -0.12, 0.05, 0.065, 0.3, gunMetal)
    b.cube(0, 0.075, -0.1, 0.035, 0.02, 0.24, gunSteel)
    barrel(b, -0.26, 0.016, 0.06, gunSteel, 0.035)
    b.at(0, -0.07, 0.01, { rx: 0.25 }, () => b.cube(0, 0, 0, 0.042, 0.16, 0.06, gunRust))
    b.cube(0, 0.1, -0.2, 0.01, 0.02, 0.01, small(TEX.PLATE, [0.3, 1, 0.4], 6))
    hand(b, 0, -0.08, 0.02)
    hand(b, -0.05, -0.1, -0.02, 0.5)
  }),
  smg: model((b) => {
    b.cube(0, 0.02, -0.14, 0.07, 0.1, 0.4, gunMetal)
    barrel(b, -0.33, 0.026, 0.16, gunSteel, 0.03)
    b.cube(0, -0.13, -0.18, 0.04, 0.24, 0.07, gunRust)
    b.at(0, -0.09, 0.03, { rx: 0.25 }, () => b.cube(0, 0, 0, 0.045, 0.15, 0.06, gunMetal))
    b.cube(0, 0.09, -0.16, 0.025, 0.03, 0.2, gunSteel)
    b.cube(0.037, 0.03, -0.1, 0.006, 0.02, 0.12, small(TEX.PLATE, [1, 0.6, 0.1], 4))
    hand(b, 0, -0.1, 0.04)
    hand(b, -0.02, -0.08, -0.3, 0.4)
  }),
  rifle: model((b) => {
    b.cube(0, 0.02, -0.16, 0.07, 0.11, 0.48, gunMetal)
    b.cube(0, 0.01, -0.48, 0.055, 0.07, 0.22, gunRust)
    barrel(b, -0.58, 0.018, 0.24, gunSteel, 0.025)
    b.at(0, -0.14, -0.2, { rx: -0.25 }, () => b.cube(0, 0, 0, 0.045, 0.22, 0.08, gunSteel))
    b.at(0, -0.09, 0.03, { rx: 0.25 }, () => b.cube(0, 0, 0, 0.045, 0.15, 0.06, gunMetal))
    b.cube(0, 0.11, -0.18, 0.04, 0.05, 0.16, gunMetal)
    b.cube(0, 0.115, -0.264, 0.028, 0.034, 0.005, small(TEX.PLATE, [0.25, 0.9, 1], 4))
    hand(b, 0, -0.1, 0.04)
    hand(b, -0.02, -0.06, -0.46, 0.4)
  }),
  shotgun: model((b) => {
    b.cube(0, 0.01, -0.08, 0.08, 0.11, 0.34, gunRust)
    for (const x of [-0.024, 0.024]) barrel(b, -0.22, 0.026, 0.52, gunSteel, 0.03, x)
    b.cube(0, -0.035, -0.45, 0.075, 0.06, 0.2, small(TEX.PLATE, [0.75, 0.4, 0.15]))
    b.at(0, -0.08, 0.05, { rx: 0.35 }, () => b.cube(0, 0, 0, 0.05, 0.15, 0.07, gunMetal))
    hand(b, 0, -0.09, 0.05)
    hand(b, -0.02, -0.08, -0.44, 0.4)
  }),
  rpg: model((b) => {
    barrel(b, 0.35, 0.075, 0.95, small(TEX.PLATE, [0.36, 0.42, 0.32]), 0.06)
    barrel(b, -0.52, 0.095, 0.08, small(TEX.HAZARD, [1, 1, 1]), 0.06)
    b.at(0, 0.06, -0.6, { rx: -Math.PI / 2 }, () => b.cyl(0, 0, 0, 0.065, 0.2, small(TEX.PLATE, [1, 0.35, 0.1], 0.5), { sides: 9, r1: 0.01 }))
    b.cube(0, -0.08, -0.05, 0.05, 0.16, 0.06, gunMetal)
    b.cube(-0.08, 0.15, -0.2, 0.05, 0.08, 0.1, gunMetal)
    hand(b, 0, -0.09, -0.03)
    hand(b, -0.02, -0.04, -0.4, 0.4)
  }),
  water: model((b) => {
    b.cyl(0, -0.06, -0.1, 0.036, 0.12, small(TEX.PLATE, [0.2, 0.5, 0.85], 0.1, 1), { sides: 10 })
    b.cyl(0, 0.12, -0.1, 0.036, 0.16, small(TEX.PLATE, [0.2, 0.5, 0.85], 0.1, 1), { sides: 10, r1: 0.015 })
    b.cyl(0, 0.16, -0.1, 0.018, 0.185, small(TEX.PLATE, [0.85, 0.85, 0.8]), { sides: 8 })
    hand(b, 0.01, -0.03, -0.05)
  }),
  food: model((b) => {
    b.cyl(0, -0.04, -0.1, 0.05, 0.09, gunSteel, { sides: 12 })
    b.cyl(0, -0.015, -0.1, 0.052, 0.065, small(TEX.PLATE, [0.75, 0.4, 0.12]), { sides: 12 })
    hand(b, 0.01, -0.04, -0.05)
  }),
  medkit: model((b) => {
    b.cube(0, 0.04, -0.12, 0.2, 0.13, 0.08, small(TEX.PLATE, [0.7, 0.13, 0.1]))
    b.cube(0, 0.04, -0.078, 0.022, 0.08, 0.006, small(TEX.PLATE, [0.9, 0.9, 0.88]))
    b.cube(0, 0.04, -0.077, 0.08, 0.022, 0.006, small(TEX.PLATE, [0.9, 0.9, 0.88]))
    hand(b, 0.01, -0.06, -0.07)
  }),
  filter: model((b) => {
    b.at(0, 0.03, -0.1, { rx: 1.2 }, () => {
      b.cyl(0, 0, 0, 0.06, 0.06, small(TEX.PLATE, [0.4, 0.46, 0.22]), { sides: 12 })
      b.cyl(0, 0.06, 0, 0.045, 0.075, small(TEX.GRATE, [0.8, 0.8, 0.8]), { sides: 12 })
    })
    hand(b, 0.01, -0.05, -0.06)
  }),
  battery: model((b) => {
    b.cube(0, 0.03, -0.1, 0.075, 0.13, 0.05, small(TEX.PLATE, [0.2, 0.24, 0.2]))
    b.cube(0, 0.03, -0.073, 0.05, 0.07, 0.006, small(TEX.PLATE, [0.35, 1, 0.3], 2))
    b.cube(0, 0.105, -0.1, 0.03, 0.02, 0.03, gunSteel)
    hand(b, 0.01, -0.05, -0.06)
  }),
  tool: model((b) => {
    b.cube(0, 0.02, -0.1, 0.09, 0.1, 0.2, small(TEX.PLATE, [0.95, 0.65, 0.12]))
    barrel(b, -0.2, 0.03, 0.12, gunSteel, 0.02)
    b.cube(0, 0.08, -0.08, 0.06, 0.03, 0.08, small(TEX.PLATE, [0.2, 0.9, 1], 5))
    b.cube(0, -0.08, 0, 0.045, 0.14, 0.06, gunMetal)
    hand(b, 0, -0.1, 0.02)
  }),
  hands: model((b) => {
    hand(b, 0.02, -0.08, -0.02, 0.15)
  }),
}
