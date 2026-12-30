import { createRng, hash } from '../core/rng.js'
import { local, zoneAt } from './city.js'
import { turned } from './collision.js'
import { GROUND_FLOOR } from './grid.js'

// colliders of everything that stands still, in the frame of its lot: x, z, half width, half depth, top, bottom
const whole = (B) => [[0, 0, B.w / 2, B.d / 2, B.h]]
const both = (x, ...rest) => [[-x, ...rest], [x, ...rest]]
const row = (n, span, z, r, top) => Array.from({ length: n }, (_, i) => [(n > 1 ? i / (n - 1) - 0.5 : 0) * span, z, r, r, top])

// width of the two units that form the open shop
export const SHOP_W = 9
export const shopOf = (B) => ({ x0: -B.w / 2, x1: -B.w / 2 + SHOP_W, z0: -B.d / 2 + 0.3, z1: B.d / 2 - 0.3 })

const fence = (B) => {
  const [z, side] = [B.d / 2 + B.yard, (B.w - 3) / 4]
  return B.yard ? [[-B.w / 2 + side, z, side, 0.1, 1.5], [B.w / 2 - side, z, side, 0.1, 1.5]] : []
}

const SOLIDS = {
  ruko(B) {
    if (!B.shop) return whole(B)
    const { x0, x1, z0, z1 } = shopOf(B)
    const mid = (x0 + x1) / 2
    const out = [
      [mid, 0, SHOP_W / 2, B.d / 2, B.h, 3.9],
      [x0 + 0.15, 0, 0.15, B.d / 2, 3.9], [x1 - 0.15, 0, 0.15, B.d / 2, 3.9], [mid, z0 - 0.15, SHOP_W / 2, 0.15, 3.9],
    ]
    if (B.shop === 2) out.push([x0 + 1.5, z1 + 0.15, 1.5, 0.15, 3.9], [x1 - 1.5, z1 + 0.15, 1.5, 0.15, 3.9], [mid, z1 + 0.15, 1.5, 0.15, 3.9, 3.35])
    if (B.w > SHOP_W + 0.1) out.push([(x1 + B.w / 2) / 2, 0, (B.w / 2 - x1) / 2, B.d / 2, B.h])
    return out
  },
  house: (B) => [...whole(B), ...fence(B)],
  villa: (B) => [...whole(B), ...fence(B)],
  stall: (B) => [...row(4, B.w - 1, B.d / 2 - 0.4, 0.14, 3.6), ...row(4, B.w - 1, 0.4 - B.d / 2, 0.14, 3.6), [0, -1.4, B.w / 2 - 1.6, 0.6, 0.95], [0, 1.8, B.w / 2 - 1.6, 0.6, 0.95]],
  halte: (B) => [...both(8.6, 0, 0.9, 1.1, 3.6), [0, -1.2, 8, 0.08, 1.3], [0, 1.2, 8, 0.08, 1.3], [0, 0, 10, 1.4, 4.2, 3.5]],
  krl: (B) => (B.up ? [] : whole(B)),
  lot: (B) => fit(B).items.map((o) => [o.x, o.z, o.hx, o.hz, o.h]),
  station(B) {
    if (B.up) return [...both(B.w / 2 - 4, -11.5, 4, 3, 4), ...row(7, B.w - 6, 8, 0.4, 8), ...row(7, B.w - 6, -8, 0.4, 8)]
    return [[0, -14.5, B.w * 0.3, 4.5, 8], ...row(8, B.w - 4, 6.6, 0.15, 4.2), ...row(8, B.w - 4, -6.6, 0.15, 4.2)]
  },
  monas: () => [[0, 0, 9, 9, 14], [0, 0, 22.5, 22.5, 17.6, 14], [0, 0, 4.6, 4.6, 118, 17.6]],
  istana: () => [[0, -4, 21, 11, 13], ...both(31, -4, 10, 9, 8), [0, 9.6, 13, 2.6, 1.1], ...row(6, 22, 11.4, 0.62, 10.6)],
  negara: () => [[0, -2, 29, 8, 10.5], ...row(8, 34, 8, 0.4, 9)],
  istiqlal: (B) => [[-4, 0, 22, 18, 24], [-4, 0, 13, 13, 40, 24], [23, 14, 2.6, 2.6, 78], [23, -8, 3, 11, 9]],
  katedral: () => [[0, -4, 7, 17, 18], [0, -6, 12, 3.6, 16], ...both(7.4, 17, 3.2, 3.2, 26)],
  banteng: () => [[0, 0, 4.4, 4.4, 1], [0, 0, 1.7, 1.7, 26]],
  balaikota: () => [[0, 0, 16, 9, 9], ...both(23.5, -2, 7, 7, 7), ...row(4, 14, 15, 0.35, 5.4), [-8, -40, 14, 13, 82]],
  dpr: () => [[0, -4, 48, 20, 9], [0, 18.6, 15, 3, 1.6], [0, 23, 17, 2, 0.8], ...both(20, -4, 19, 17, 21, 9), [58, -26, 9, 22, 58], [-58, -24, 9, 16, 34]],
  gbk() {
    // an oval of short walls with four gates
    const out = []
    for (let i = 0; i < 40; i++) {
      if (i % 10 === 0) continue
      const a = (i / 40) * Math.PI * 2
      out.push([Math.cos(a) * 27, Math.sin(a) * 35.6, 2.9, 3.6, 17, 0, Math.atan2(Math.cos(a) * 35.6, Math.sin(a) * 27)])
    }
    return out
  },
  selamat: () => [[0, 0, 8.6, 8.6, 0.5], ...both(1.6, 0, 0.7, 0.9, 11), [0, 0, 3, 1.4, 11.6, 11]],
  arjuna: () => [[0, 0, 10, 3.4, 1.6], [2, 0, 7, 1.6, 5]],
  tani: () => [[0, 0, 1.7, 1.7, 5.4], [0, 0, 0.8, 0.8, 9, 5.4]],
  museum: () => [[0, -3, 20, 12, 9], ...row(6, 14, 11.4, 0.5, 7), [0, 21, 1.4, 1, 3.6]],
  wisma46: () => [[0, 0, 17, 17, 14], [0, 0, 11, 11, 190]],
  sarinah: () => [[0, 0, 17, 15, 18], [0, -2, 10, 9, 58]],
  hospital: (B) => [[0, -B.d * 0.12, B.w / 2, B.d * 0.38, B.h || 24], ...row(4, 12, B.d / 2 - 0.5, 0.3, 4)],
  masjid: () => [[0, -2, 9, 9, 8.5], [10.4, 9.6, 1.3, 1.3, 26]],
  mosque: () => [[0, -1, 5, 5, 5.4], [5.4, 5.2, 0.7, 0.7, 15]],
}

const HEIGHTS = { mall: 26, pasar: 17, hotel: 48, kantor: 12.4, walikota: 27, hospital: 24 }
export const heightOf = (B) => B.h || HEIGHTS[B.t] || 12

export function solids(B) {
  if (B.boxes) return B.boxes
  const list = SOLIDS[B.t]?.(B) ?? [[0, 0, B.w / 2, B.d / 2, heightOf(B)]]
  B.boxes = list.map(([x, z, hx, hz, y1, y0 = 0, turn = 0]) => {
    const [wx, wz] = local(B, x, z)
    return turned(wx, wz, B.yaw + turn, hx, hz, y0, y1)
  })
  return B.boxes
}

// machines the city system put on empty lots, by the kind of the zone around them
const PLANT = [
  { yard: 1 },
  { turbine: 4, boiler: 3, pipes: 3, parking: 2, yard: 1, billboard: 1 },
  { containers: 4, shelves: 2, assembly: 4, parking: 2, yard: 1, billboard: 1 },
  { tanks: 4, chillers: 4, pipes: 1, parking: 2, yard: 1, billboard: 1 },
]
export function fit(B) {
  if (B.plan) return B.plan
  const rng = createRng(hash(B.seed, 17))
  const { kind } = zoneAt(B.x, B.z)
  const t = rng.weighted(PLANT[kind])
  const [w, d] = [B.w, B.d]
  const plan = (B.plan = { t, kind, items: [], hazards: [], lamps: [], cars: [] })
  const add = (name, x, z, hx, hz, h, extra) => plan.items.push({ t: name, x, z, hx, hz, h, s: rng.int(1, 65535), ...extra })
  const [q, r] = [w / 4, d / 4]
  if (t === 'turbine') {
    add('turbine', 0, -1.5, w / 2 - 1, 2.7, 5)
    plan.hazards.push({ t: 'steam', x: rng.range(-q, q), z: d / 2 - 2 })
    plan.lamps.push([0, 2, 2.2, 8, 0.8])
  } else if (t === 'boiler' || t === 'tanks') {
    const hot = t === 'boiler' ? 1 : 0
    for (const s of [-1, 1]) add('tank', s * q, s * r * 0.6, 2.5, 2.5, 6 + rng.int(0, 3), { hot })
    if (hot) plan.hazards.push({ t: 'steam', x: 0, z: d / 2 - 2 })
    plan.lamps.push([0, 1.6, 0, 8, hot ? 1.1 : 0.8])
  } else if (t === 'pipes') {
    for (const [x, z] of [[-q, -r], [q, -r], [0, r], [-q * 1.4, r]]) add('pipes', x, z, 1.3, 1.3, 9 + rng.int(0, 4))
    if (kind === 1) plan.hazards.push({ t: 'steam', x: q, z: r })
  } else if (t === 'containers') {
    for (let i = 0; i < 4; i++) if (rng.chance(0.8)) add('container', rng.range(-1, 1) * (w / 2 - 3.6), (i - 1.5) * 3.1, 3, 1.22, 2.6 * rng.weighted({ 1: 5, 2: 4, 3: 1 }))
  } else if (t === 'shelves') {
    for (const z of [-r, r]) add('shelf', 0, z, w / 2 - 1.5, 1, 5)
  } else if (t === 'assembly') {
    add('conveyor', 0, -2, w / 2 - 1, 0.9, 0.9)
    for (const x of rng.pick([[0], [-q, q]])) {
      add('armbase', x, 1.4, 1.1, 1.1, 1.2)
      plan.hazards.push({ t: 'arm', x, z: 1.4 })
    }
  } else if (t === 'chillers') {
    for (const x of [-q, q]) add('chiller', x, 0, 1.3, d / 2 - 1.5, 3.6)
    plan.lamps.push([0, 1, 0, 8, 0.8])
  } else if (t === 'parking') {
    for (let x = -w / 2 + 2; x < w / 2 - 1; x += 3) if (rng.chance(0.6)) add('car', x, -d / 2 + 3.4, 0.95, 2.4, 1.3, { yaw: rng.chance(0.5) ? 0 : Math.PI })
  } else if (t === 'billboard') add('billboard', 0, -d / 2 + 2, 3, 0.2, 10)
  if (t === 'yard') for (let i = 0; i < 3; i++) add('rubble', rng.range(-1, 1) * (w / 2 - 2), rng.range(-1, 1) * (d / 2 - 2), 1, 1, 0.7)
  return plan
}
export { GROUND_FLOOR }
