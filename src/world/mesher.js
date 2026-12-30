import { createRng } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { GeoBuilder, LIGHT_RANGE, TEX, shade, style } from '../procedural/GeoBuilder.js'
import { CELL, CHUNK as N, CHUNK_M } from './grid.js'

const WHITE = [1, 1, 1]
const DARK = [0.34, 0.35, 0.37]
const CONTAINER_COLORS = [[0.75, 0.22, 0.14], [0.16, 0.36, 0.56], [0.78, 0.55, 0.12], [0.3, 0.45, 0.32], [0.6, 0.6, 0.6], [0.42, 0.26, 0.2]]
const BULK = 3

const draw = {
  wall(b, p, D, rng) {
    const [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL, (p.x + p.w) * CELL, (p.z + p.d) * CELL]
    const body = style(TEX.PANEL, D.wall, 0, 0.5)
    b.box(x0, 0, z0, x1, p.h, z1, body, 1.8)
    b.box(x0 - 0.06, 0, z0 - 0.06, x1 + 0.06, 0.45, z1 + 0.06, style(TEX.CONCRETE, DARK), BULK)
    b.box(x0 - 0.1, p.h - 0.35, z0 - 0.1, x1 + 0.1, p.h + 0.1, z1 + 0.1, style(TEX.RUST, shade(D.wall, 0.8)), BULK)
    if (p.low) return
    const along = p.w > p.d
    const len = along ? p.w : p.d
    const rib = style(TEX.PIPE, shade(D.wall, 0.55), 0, 0.6)
    for (let i = 0; i <= len; i += 2) {
      const m = (along ? x0 : z0) + Math.min(len * CELL - 0.2, Math.max(0.2, i * CELL))
      if (along) b.box(m - 0.18, 0.45, z0 - 0.16, m + 0.18, p.h - 0.35, z1 + 0.16, rib)
      else b.box(x0 - 0.16, 0.45, m - 0.18, x1 + 0.16, p.h - 0.35, m + 0.18, rib)
    }
    if (rng.chance(0.55)) {
      const y = 2.9 + rng.next() * 0.4
      const strip = style(TEX.PLATE, D.accent, 3.4, 0)
      const a = (along ? x0 : z0) + 0.8
      const e = (along ? x1 : z1) - 0.8
      if (along) b.box(a, y, z0 - 0.08, e, y + 0.09, z1 + 0.08, strip)
      else b.box(x0 - 0.08, y, a, x1 + 0.08, y + 0.09, e, strip)
    }
    if (rng.chance(0.6)) {
      const side = rng.chance(0.5) ? 1 : -1
      const pipe = style(TEX.PIPE, rng.pick([[0.8, 0.42, 0.26], [0.5, 0.55, 0.58], [0.62, 0.6, 0.4]]), 0, 0.7)
      for (const [y, r] of [[4.3, 0.17], [4.75, 0.11]]) {
        if (along) b.at(x0, y, side > 0 ? z1 + 0.32 : z0 - 0.32, { rz: -Math.PI / 2 }, () => b.cyl(0, 0.02, 0, r, x1 - x0, pipe, { sides: 7, rows: len >> 1 || 1, caps: false }))
        else b.at(side > 0 ? x1 + 0.32 : x0 - 0.32, y, z0, { rx: Math.PI / 2 }, () => b.cyl(0, 0.02, 0, r, z1 - z0, pipe, { sides: 7, rows: len >> 1 || 1, caps: false }))
      }
    }
  },
  column(b, p, D) {
    const body = style(TEX.CONCRETE, shade(D.wall, 0.9), 0, 0.3)
    b.box(0, 0, 0, 3, 1.1, 3, style(TEX.CONCRETE, DARK), 1.5)
    b.box(0.35, 1.1, 0.35, 2.65, p.h, 2.65, body, 2)
    b.box(0.3, 1.1, 0.3, 2.7, 1.55, 2.7, style(TEX.HAZARD))
    for (const y of [5, 10, 15, 20]) if (y < p.h) b.box(0.1, y, 0.1, 2.9, y + 0.5, 2.9, style(TEX.RUST, shade(D.wall, 0.7)))
    b.box(-0.2, p.h - 0.8, -0.2, 3.2, p.h, 3.2, style(TEX.PANEL, DARK))
    b.box(1.35, p.h, 1.35, 1.65, p.h + 0.5, 1.65, style(TEX.PLATE, [1, 0.1, 0.06], 8))
  },
  gate(b, p, D) {
    const put = (a0, y0, a1, y1, s, pad = 0) => (p.v ? b.box(-pad, y0, a0, 3 + pad, y1, a1, s, BULK, true) : b.box(a0, y0, -pad, a1, y1, 3 + pad, s, BULK, true))
    put(15, 4.7, 24, p.h, style(TEX.PANEL, D.wall, 0, 0.5))
    put(14.9, 4.55, 24.1, 5, style(TEX.HAZARD), 0.12)
    put(14.75, 0, 15.12, 4.6, style(TEX.HAZARD), 0.12)
    put(23.88, 0, 24.25, 4.6, style(TEX.HAZARD), 0.12)
    put(17.5, 5.25, 21.5, 5.75, style(TEX.SCREEN, D.accent, 2.6), 0.08)
  },
  roof(b, p, D) {
    const [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL, (p.x + p.w) * CELL, (p.z + p.d) * CELL]
    b.box(x0 + 0.2, p.h - 0.02, z0 + 0.2, x1 - 0.2, p.h + 0.2, z1 - 0.2, style(TEX.GRATE, shade(D.wall, 0.6)), BULK, true)
    b.box(x0 + 3.5, p.h + 0.2, z0 + 3.5, x0 + 6, p.h + 1.4, z0 + 6, style(TEX.TECH, [0.7, 0.7, 0.7]))
  },
  block(b, p, D, rng) {
    const [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL, (p.x + p.w) * CELL, (p.z + p.d) * CELL]
    const tint = shade(D.wall, rng.range(0.75, 1))
    b.box(x0, 0, z0, x1, 4.4, z1, style(TEX.PANEL, tint, 0, 0.5), 1.8)
    b.box(x0 - 0.05, 0, z0 - 0.05, x1 + 0.05, 0.4, z1 + 0.05, style(TEX.CONCRETE, DARK), BULK)
    b.box(x0 - 0.15, 4.4, z0 - 0.15, x1 + 0.15, 4.8, z1 + 0.15, style(TEX.RUST, shade(tint, 0.7)), BULK, true)
    b.box(x0 + 0.3, 4.8, z0 + 0.3, x1 - 0.3, p.h, z1 - 0.3, style(TEX.WINDOWS, [1, 0.8, 0.5], 1.3, 0.6), 4)
    b.box(x0, p.h, z0, x1, p.h + 0.5, z1, style(TEX.CONCRETE, DARK), BULK, true)
    for (let i = 0; i < 3; i++) {
      const x = rng.range(x0 + 1, x1 - 3)
      const z = rng.range(z0 + 1, z1 - 3)
      b.box(x, p.h + 0.5, z, x + rng.range(1, 2.5), p.h + rng.range(1.2, 3), z + rng.range(1, 2.5), style(TEX.TECH, [0.6, 0.6, 0.62]))
    }
    const px = rng.chance(0.5) ? x0 - 0.25 : x1 + 0.25
    b.cyl(px, 0, z0 + 1.2, 0.22, p.h + 1.5, style(TEX.PIPE, [0.7, 0.4, 0.28], 0, 0.7), { sides: 8, rows: 4 })
  },
  tower(b, p, D, rng) {
    let [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL, (p.x + p.w) * CELL, (p.z + p.d) * CELL]
    b.box(x0, 0, z0, x1, 5, z1, style(TEX.PANEL, D.wall, 0, 0.5), 2.2)
    b.box(x0 - 0.2, 5, z0 - 0.2, x1 + 0.2, 5.6, z1 + 0.2, style(TEX.HAZARD), BULK, true)
    let y = 5.6
    while (y < p.h - 4) {
      const top = Math.min(p.h, y + rng.range(9, 15))
      const cut = rng.range(0.4, 1.8)
      ;[x0, z0, x1, z1] = [x0 + cut, z0 + cut * rng.next(), x1 - cut * rng.next(), z1 - cut]
      b.box(x0, y, z0, x1, top, z1, style(TEX.WINDOWS, rng.chance(0.5) ? D.lamps[0] : [1, 0.85, 0.6], 1.5, 0.6), 6)
      b.box(x0 - 0.3, top - 0.6, z0 - 0.3, x1 + 0.3, top, z1 + 0.3, style(TEX.CONCRETE, DARK), 6, true)
      y = top
    }
    const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2]
    b.cyl(mx, y, mz, 0.3, y + 9, style(TEX.PIPE, DARK), { r1: 0.08, sides: 6 })
    b.box(mx - 0.4, y + 9, mz - 0.4, mx + 0.4, y + 9.8, mz + 0.4, style(TEX.PLATE, [1, 0.08, 0.05], 10))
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
        b.cyl(0, y, 0, r * 0.875, y + 0.16, style(TEX.PLATE, D.accent, 5), { sides: 18, caps: false })
      }
      b.cyl(0, len, 0, r * 0.7, len + 0.5, style(TEX.TECH, D.accent, 1.4), { sides: 14, r1: r * 0.4 })
      b.cyl(0, -0.45, 0, r * 0.4, 0.05, style(TEX.TECH, D.accent, 1.4), { sides: 14, r1: r * 0.7 })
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
    b.cyl(cx, 1.1, cz, r + 0.03, 1.35, style(TEX.PLATE, glow, p.hot ? 6 : 3), { sides: 18, caps: false })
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
    const [x0, z0, x1, z1] = [p.x * CELL, p.z * CELL, (p.x + p.w) * CELL, (p.z + p.d) * CELL]
    const rim = style(TEX.CONCRETE, DARK)
    b.face([x0 + 0.4, 0.025, z1 - 0.4], [1, 0, 0], [0, 0, -1], x1 - x0 - 0.8, z1 - z0 - 0.8, style(TEX.SCREEN, D.accent, 0.9, 1, 6), 3)
    b.box(x0, 0, z0, x1, 0.12, z0 + 0.4, rim, BULK)
    b.box(x0, 0, z1 - 0.4, x1, 0.12, z1, rim, BULK)
    b.box(x0, 0, z0, x0 + 0.4, 0.12, z1, rim, BULK)
    b.box(x1 - 0.4, 0, z0, x1, 0.12, z1, rim, BULK)
  },
  reactor(b, p, D) {
    const c = 18
    const r = 8.6
    b.cyl(c, 0, c, r, 3, style(TEX.CONCRETE, shade(D.wall, 0.7)), { sides: 24, rows: 2 })
    b.cyl(c, 3, c, r - 0.6, 3.5, style(TEX.HAZARD), { sides: 24 })
    b.cyl(c, 3.5, c, 5.4, p.h - 5, style(TEX.WINDOWS, D.accent, 2.4, 0.6), { sides: 20, rows: 6, caps: false })
    for (let y = 5; y < p.h - 5; y += 4.2) b.cyl(c, y, c, 6.1, y + 1.3, style(TEX.PANEL, D.wall, 0, 0.7), { sides: 20 })
    b.cyl(c, p.h - 5, c, 6.6, p.h, style(TEX.RUST, D.wall), { sides: 20, r1: 3.2 })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      b.cyl(c + Math.cos(a) * 7.4, 3, c + Math.sin(a) * 7.4, 0.4, p.h - 4, style(TEX.PIPE, [0.7, 0.42, 0.3], 0, 0.7), { sides: 8, rows: 4 })
    }
  },
  crane(b, p) {
    const s = style(TEX.PANEL, [1, 0.62, 0.1], 0, 0.5)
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
      b.at(x + rng.range(0.6, 2.4), rng.range(0.05, 0.4), z + rng.range(0.6, 2.4), { ry: rng.next() * 3, rx: rng.range(-0.4, 0.4), rz: rng.range(-0.4, 0.4) }, () => b.cube(0, 0, 0, w, rng.range(0.15, 0.55), w * rng.range(0.4, 1), style(rng.pick([TEX.RUST, TEX.CONCRETE, TEX.PANEL]), shade(D.wall, 0.8))))
    }
  },
  debris(b, p, D, rng) {
    for (let i = p.w * p.d > 20 ? 14 : 6; i > 0; i--) {
      const w = rng.range(0.1, 0.45)
      b.at(rng.range(p.x, p.x + p.w) * CELL, 0.05, rng.range(p.z, p.z + p.d) * CELL, { ry: rng.next() * 3 }, () => b.cube(0, 0, 0, w, 0.1, w * rng.range(0.3, 1), style(rng.pick([TEX.RUST, TEX.TECH, TEX.PLATE]), [0.6, 0.55, 0.5])))
    }
  },
  catwalk(b, p, D) {
    const z = 19.5
    b.box(0, p.h, z - 0.9, CHUNK_M, p.h + 0.12, z + 0.9, style(TEX.GRATE, [0.5, 0.5, 0.52]), 3, true)
    const rail = style(TEX.PIPE, [0.85, 0.6, 0.14], 0, 0.5)
    for (const s of [-0.9, 0.86]) {
      b.box(0, p.h + 0.95, z + s, CHUNK_M, p.h + 1.02, z + s + 0.04, rail, 6, true)
      for (let x = 0; x <= CHUNK_M; x += 3) b.box(Math.min(x, 35.9), p.h, z + s, Math.min(x, 35.9) + 0.05, p.h + 1, z + s + 0.04, rail)
    }
    for (const x of [6, 18, 30]) b.cyl(x, p.h + 0.1, z, 0.03, p.h + 14, style(TEX.PIPE, DARK), { sides: 4, caps: false })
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

function floor(b, L, D) {
  const s = style(TEX.FLOOR, D.floor, 0, 0.75)
  b.face([0, 0, CHUNK_M], [1, 0, 0], [0, 0, -1], CHUNK_M, CHUNK_M, s, 1.5)
  const line = style(TEX.HAZARD, shade(WHITE, 0.75), 0, 0.3)
  if (!L.props.some((p) => p.t === 'reactor' || p.t === 'tower' || p.t === 'crane' || p.t === 'tankfarm' || (p.t === 'turbine' && p.w === 6))) {
    for (const v of [14.75, 24.95]) {
      b.face([3.4, 0.015, v + 0.15], [1, 0, 0], [0, 0, -1], 11, 0.3, line, 3)
      b.face([25.2, 0.015, v + 0.15], [1, 0, 0], [0, 0, -1], 10.4, 0.3, line, 3)
      b.face([v - 0.15, 0.015, 14.4], [1, 0, 0], [0, 0, -1], 0.3, 11, line, 3)
      b.face([v - 0.15, 0.015, 35.6], [1, 0, 0], [0, 0, -1], 0.3, 10.4, line, 3)
    }
  }
}

function lampBody(b, l) {
  const glow = style(TEX.PLATE, l.c, l.dead ? 0.1 : 9)
  if (l.kind === 'pole') {
    b.cyl(l.x, 0, l.z, 0.09, l.y + 0.1, style(TEX.PIPE, DARK, 0, 0.5), { sides: 6 })
    b.box(l.x - 0.2, 0, l.z - 0.2, l.x + 0.2, 0.3, l.z + 0.2, style(TEX.HAZARD))
    b.cube(l.x, l.y + 0.12, l.z, 0.75, 0.12, 0.3, style(TEX.PLATE, DARK))
    b.cube(l.x, l.y + 0.03, l.z, 0.65, 0.08, 0.22, glow)
  } else if (l.kind === 'wall' || l.kind === 'hang' || l.kind === 'ceiling') {
    b.cube(l.x, l.y, l.z, 0.35, 0.16, 0.5, glow)
  }
}

function bake(b, lamps, sample) {
  const n = b.count
  const light = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]]
    const [nx, ny, nz] = [b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2]]
    let ao = 1
    if (y < 0.1 && ny > 0.9) {
      for (const [dx, dz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) if (sample(x + dx, z + dz).h > 0.8) ao *= 0.68
    } else if (y < 3) ao = 0.55 + 0.45 * Math.min(1, y / 2.4)
    b.col[i * 4 + 3] = ao

    const [ox, oy, oz] = [x + nx * 0.3, y + ny * 0.3 + 0.05, z + nz * 0.3]
    const roofed = y < 4.2 && sample(ox, oz).roof
    let [r, g, bl] = [0, 0, 0]
    for (const l of lamps) {
      const [dx, dy, dz] = [l.x - ox, l.y - oy, l.z - oz]
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > l.r * l.r || roofed !== l.roofed) continue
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
    light[i * 4 + 3] = 255
  }
  return light
}

// camera-facing sprites: kind 0 = halo, kind 1 = vertical shaft
function glowGeometry(lamps) {
  const pos = []
  const off = []
  const uv = []
  const col = []
  const idx = []
  const quad = (l, kind, corners, k) => {
    const base = pos.length / 3
    for (const [ox, oy, u, v] of corners) {
      pos.push(l.x, l.y, l.z)
      off.push(ox, oy)
      uv.push(u, v)
      col.push(l.c[0] * k, l.c[1] * k, l.c[2] * k, kind * 10 + l.s)
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  for (const l of lamps) {
    if (l.kind === 'none') continue
    quad(l, 0, [[-1.5, -1.5, -1, -1], [1.5, -1.5, 1, -1], [1.5, 1.5, 1, 1], [-1.5, 1.5, -1, 1]], 0.55)
    if (l.kind === 'pole' || l.kind === 'hang') {
      const h = l.y
      quad(l, 1, [[-h * 0.75, -h, -1, 0], [h * 0.75, -h, 1, 0], [0.35, 0, 1, 1], [-0.35, 0, -1, 1]], 0.14)
    }
  }
  return { pos: new Float32Array(pos), off: new Float32Array(off), uv: new Float32Array(uv), col: new Float32Array(col), idx: new Uint16Array(idx) }
}

export function buildChunk(getLayout, cx, cz) {
  const L = getLayout(cx, cz)
  const D = DISTRICTS[L.district]
  const b = new GeoBuilder()
  floor(b, L, D)
  for (const p of L.props) draw[p.t](b, p, D, createRng(p.s))
  for (const h of L.hazards) {
    if (h.t !== 'steam') continue
    b.cyl(h.x, 0, h.z, 0.75, 0.08, style(TEX.HAZARD), { sides: 12 })
    b.cyl(h.x, 0.08, h.z, 0.55, 0.1, style(TEX.GRATE, [0.5, 0.4, 0.35]), { sides: 12 })
  }
  for (const l of L.lamps) lampBody(b, l)

  const none = { h: 0, roof: 0 }
  const near = new Map()
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) near.set(dz * 3 + dx, getLayout(cx + dx, cz + dz))
  const out = { h: 0, roof: 0 }
  const sample = (x, z) => {
    const gx = Math.floor(x / CELL)
    const gz = Math.floor(z / CELL)
    const M = near.get(Math.floor(gz / N) * 3 + Math.floor(gx / N))
    if (!M) return none
    const i = (((gz % N) + N) % N) * N + (((gx % N) + N) % N)
    out.h = M.h[i]
    out.roof = M.roof[i]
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
  const light = bake(b, lamps, sample)
  let top = 0
  for (const p of L.props) top = Math.max(top, p.h)
  return { solid: b.pack(light), glow: glowGeometry(L.lamps), top: top + 10 }
}
