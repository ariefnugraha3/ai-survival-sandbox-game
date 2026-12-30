import { createRng, hash } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { LOOT } from '../data/loot.js'
import { DECK_Y, RAIL_HALF, TOLL_Y, along, chunkKind, deckIndex, fillOf, haltes, inCity, inGap, linesIn, local, lotsIn, lotsOf, medianAt, onPath, parkAt, pathIndex, railIndex, riverIndex, roadIndex, toll, tollIndex, trackIndex, wallIn, wallIndex, waterAt, zoneOfChunk } from './city.js'
import { away, turned } from './collision.js'
import { CELL, CHUNK as N, CHUNK_M, HOME_X, HOME_Z, WORLD, inBuildZone, isHome } from './grid.js'
import { fit, heightOf, shopOf, solids } from './shapes.js'

// side of the raster that light and shade are worked out on
export const FINE = 24
const F = CHUNK_M / FINE
const TOUCH = 0.55
export const CARS = { sedan: [0.93, 2.35, 1.42], taxi: [0.93, 2.35, 1.42], van: [1, 2.55, 2.1], angkot: [0.85, 1.95, 1.85], wreck: [0.93, 2.35, 1.3], bus: [1.3, 6, 3.2], truck: [1.2, 3.6, 2.9], bajaj: [0.68, 1.35, 1.7] }
const PAINTS = [[0.05, 0.05, 0.055], [0.62, 0.63, 0.64], [0.7, 0.68, 0.64], [0.32, 0.06, 0.05], [0.07, 0.12, 0.22], [0.36, 0.37, 0.39], [0.24, 0.2, 0.15], [0.12, 0.13, 0.14]]
const none = []

// what stands on one chunk. pure and deterministic: runs on the main thread for gameplay and in the worker for meshes
export function generateLayout(region, cx, cz) {
  const home = isHome(cx, cz)
  const start = cx === HOME_X && cz === HOME_Z
  const district = region.district(cx, cz)
  const D = DISTRICTS[district]
  const kind = chunkKind(cx, cz)
  const [ox, oz] = [cx * CHUNK_M, cz * CHUNK_M]
  const L = {
    cx, cz, district, gas: region.gas(cx, cz), home, start, kind,
    // per cell: highest solid, closed to robots on the ground, roof overhead, walls towards west (1) and north (2)
    h: new Float32Array(N * N), nav: new Uint8Array(N * N), roof: new Uint8Array(N * N), links: new Uint8Array(N * N), reach: new Uint8Array(N * N),
    // finer raster for the light: height, 1 indoors, 2 below a viaduct
    vis: new Float32Array(FINE * FINE), cover: new Uint8Array(FINE * FINE),
    props: [], lamps: [], loot: [], hazards: [], boxes: [], rooms: [],
  }
  if (!kind) {
    L.nav.fill(1)
    L.h.fill(30)
    return L
  }
  const fixed = createRng(hash(cx, cz, 4))
  const mine = (x, z, pad = 0) => x >= ox + pad && z >= oz + pad && x < ox + CHUNK_M - pad && z < oz + CHUNK_M - pad
  const block = (x, z, yaw, hx, hz, y1, y0 = 0, extra) => {
    const b = turned(x, z, yaw, hx, hz, y0, y1, extra)
    L.boxes.push(b)
    return b
  }
  const put = (t, x, z, extra) => L.props.push({ t, x: x - ox, z: z - oz, s: fixed.int(1, 65535), yaw: 0, h: 0, ...extra })
  const lamp = (x, y, z, r, k = 'none', c = fixed.pick(D.lamps), gain = 1, extra = null) => L.lamps.push({ x: x - ox, y, z: z - oz, r, kind: k, c: c.map((v) => v * gain), s: fixed.next(), ...extra })

  for (const B of lotsIn(cx, cz)) for (const b of solids(B)) L.boxes.push(b)
  for (const B of region.blocksIn(cx, cz)) L.boxes.push(...solids(B))
  for (const B of wallIn(cx, cz)) if (B.h) L.boxes.push(...solids(B))
  const { houses, trees } = fillOf(cx, cz)
  for (const B of houses) L.boxes.push(...solids(B))
  for (const t of trees) {
    put('tree', t.x, t.z, { h: 9, s: t.s, palm: t.palm })
    block(t.x, t.z, 0, 0.22, 0.22, 4, 0, { thin: 1 })
  }
  for (const B of lotsOf(cx, cz)) {
    if (B.shop) shopRoom(L, region, B, lamp)
    if (B.t !== 'lot') continue
    const plan = fit(B)
    for (const h of plan.hazards) {
      const [x, z] = local(B, h.x, h.z)
      if (mine(x, z)) L.hazards.push({ t: h.t, x: x - ox, z: z - oz, phase: hash(B.seed, h.t.length) % 6 })
    }
    for (const [x, y, z, r, gain] of plan.lamps) {
      const at = local(B, x, z)
      if (mine(...at)) lamp(at[0], y, at[1], r, 'none', D.accent, gain)
    }
  }
  viaducts(L, put, block, mine)
  if (!home) streets(L, region, { put, block, lamp, mine, D, ox, oz })
  else if (start) camp(L, put, block, lamp, ox, oz)
  else for (const [x, z] of [[9, 9], [27, 27]]) if ((cx + cz) % 2 === 0) lampPost(lamp, block, ox + x, oz + z, 5.2, 13, D.lamps[0])
  promenade(L, { lamp, block, put, mine, D })

  raster(L, ox, oz)
  cells(L, ox, oz)
  spread(L, region, D, ox, oz)
  return L
}

const lampPost = (lamp, block, x, z, y, r, c, extra) => {
  lamp(x, y, z, r, 'pole', c, 0.9, extra)
  block(x, z, 0, 0.14, 0.14, y, 0, { thin: 1 })
}

function shopRoom(L, region, B, lamp) {
  const { x0, x1, z0, z1 } = shopOf(B)
  const [x, z] = local(B, (x0 + x1) / 2, 0)
  L.rooms.push(turned(x, z, B.yaw, (x1 - x0) / 2 - 0.2, (z1 - z0) / 2, 0, 3.9))
  lamp(x, 3.65, z, 8, 'ceiling')
  const rng = createRng(hash(region.seed, region.epoch, B.seed))
  const locked = B.shop === 2
  const lay = (t, a, d) => {
    const [px, pz] = local(B, a, d)
    L.loot.push({ t, x: px - L.cx * CHUNK_M, z: pz - L.cz * CHUNK_M, yaw: B.yaw })
  }
  if (locked) lay('steeldoor', (x0 + x1) / 2, z1 + 0.15)
  lay(locked ? 'vault' : 'locker', x0 + 2, z0 + (locked ? 0.66 : 0.4))
  lay(rng.chance(0.5) ? 'crate' : 'locker', x0 + 4.4, z0 + 0.7)
  if (rng.chance(0.5)) lay('crate', x1 - 1.6, z0 + 0.8)
}

function viaducts(L, put, block, mine) {
  for (const [index, step, y, w, d] of [[deckIndex, 12, DECK_Y, 1.5, 1], [tollIndex, 22, TOLL_Y, 1.1, 1.5]]) {
    for (const [line, [from, to]] of linesIn(index, L.cx, L.cz)) {
      for (let k = Math.ceil(from / step); k * step <= to; k++) {
        const p = along(line, k * step)
        if (!mine(p.x, p.z)) continue
        const strip = roadIndex.dist(p.x, p.z, true) < 1.4 && !(roadIndex.hit.median && Math.abs(roadIndex.off) < 0.5 && medianAt(roadIndex.hit, roadIndex.s))
        if (strip || riverIndex.dist(p.x, p.z) < 1) continue
        const yaw = Math.atan2(-p.tz, p.tx)
        put('pier', p.x, p.z, { yaw, w, d, h: y, wide: line.half ?? toll.half })
        block(p.x, p.z, yaw, d, w, y)
      }
    }
  }
}

function camp(L, put, block, lamp, ox, oz) {
  for (const [x, z] of [[4.5, 4.5], [31.5, 4.5], [4.5, 31.5], [31.5, 31.5]]) lampPost(lamp, block, ox + x, oz + z, 5.2, 15, DISTRICTS[0].lamps[0])
}

function promenade(L, { lamp, block, put, mine, D }) {
  if (L.start) return
  for (const [line, [from, to]] of linesIn(pathIndex, L.cx, L.cz)) {
    for (let s = Math.ceil(from / 17) * 17; s <= Math.min(to, line.total - 4); s += 17) {
      if (s < 4) continue
      const p = along(line, s)
      const o = (Math.round(s / 17) % 2 ? 1 : -1) * (line.half + 0.8)
      const [x, z] = [p.x - p.tz * o, p.z + p.tx * o]
      if (!mine(x, z, 0.3) || L.home || onPath(x, z) < 0.5 || roadIndex.dist(x, z, true) < 1 || L.boxes.some((b) => away(b, x, z) < 0.6)) continue
      lampPost(lamp, block, x, z, 4.6, 12, D.lamps[0])
      const [bx, bz] = [x + p.tx * 2, z + p.tz * 2]
      if (mine(bx, bz, 1)) {
        const yaw = Math.atan2(p.tz * Math.sign(o), -p.tx * Math.sign(o))
        put('bench', bx, bz, { yaw, h: 1 })
        block(bx, bz, yaw, 0.8, 0.25, 0.5, 0, { thin: 1 })
      }
    }
  }
}

// traffic, lamps and everything else that lines the roads
function streets(L, region, { put, block, lamp, mine, D, ox, oz }) {
  const { cx, cz } = L
  const { mood } = zoneOfChunk(cx, cz)
  const segs = (roadIndex.cells[cz * WORLD + cx] ?? none).filter((g) => g.line.cls !== 'ramp')
  const p = { x: 0, z: 0, tx: 0, tz: 0 }
  const each = (step, offset, fn) => {
    for (const g of segs) {
      const r = g.line
      for (let k = Math.max(0, Math.ceil((g.s - offset) / step)); offset + k * step < g.s + g.len; k++) {
        const s = offset + k * step
        const t = (s - g.s) / g.len
        p.x = g.ax + g.dx * t
        p.z = g.az + g.dz * t
        p.tx = g.dx / g.len
        p.tz = g.dz / g.len
        fn(r, s, k)
      }
    }
  }
  // o metres to the right of the centre line, a metres further along it
  const spot = (o, a = 0) => [p.x - p.tz * o + p.tx * a, p.z + p.tx * o + p.tz * a]
  const facing = (o) => Math.atan2(p.tz * Math.sign(o), -p.tx * Math.sign(o))
  // nose of a vehicle that keeps to the left
  const heading = (o) => (o < 0 ? Math.atan2(-p.tx, -p.tz) : Math.atan2(p.tx, p.tz))
  const clear = (x, z, r) => !L.boxes.some((b) => b.y0 < 2 && away(b, x, z) < r)
  const dry = (x, z, r) => riverIndex.dist(x, z) > r && railIndex.dist(x, z) > r
  const edge = (x, z, r) => mine(x, z, 0.4) && dry(x, z, 1.4) && clear(x, z, r) && roadIndex.dist(x, z) > 0.15

  each(32, 12, (r, s) => {
    if (r.cls !== 'raya' || !medianAt(r, s) || !mine(p.x, p.z) || !dry(p.x, p.z, 1) || haltes.some((h) => h.road === r && Math.abs(h.mid - s) < 12) || tollIndex.dist(p.x, p.z) < 0) return
    lamp(p.x, 8.4, p.z, 17, 'twin', D.lamps[0], 1, { yaw: Math.atan2(-p.tz, p.tx) })
    block(p.x, p.z, 0, 0.16, 0.16, 8, 0, { thin: 1 })
  })
  each(16, 4, (r, s, k) => {
    if (r.cls !== 'raya' || k % 2 === 0 || !medianAt(r, s) || !mine(p.x, p.z) || !dry(p.x, p.z, 1) || !clear(p.x, p.z, 1.2) || tollIndex.dist(p.x, p.z) < 2 || deckIndex.dist(p.x, p.z) < 2) return
    put('tree', p.x, p.z, { h: 9, palm: 1, royal: 1 })
    block(p.x, p.z, 0, 0.2, 0.2, 4, 0, { thin: 1 })
  })
  each(27, 9, (r, s, k) => {
    if (r.cls === 'raya' || inGap(r, s, 3)) return
    const side = r.id % 2 ? 1 : -1
    const small = r.rank === 1
    const o = side * (small ? r.half + 0.45 : r.half + 0.5)
    const [x, z] = spot(o)
    if (!edge(x, z, 0.5)) return
    lamp(x, small ? 4.6 : 6.2, z, small ? 10 : 14, 'pole', undefined, 0.95, { yaw: facing(o) })
    block(x, z, 0, 0.12, 0.12, 6, 0, { thin: 1 })
    if (r.closed || s + 27 > r.total) return
    // cables hang from pole to pole
    const n = along(r, s + 27)
    put('wires', x, z, { h: 7, to: [n.x - n.tz * o - ox, n.z + n.tx * o - oz], y: small ? 5.2 : 7.2, n: small ? 3 : 5 })
  })
  each(11, 5.5, (r, s, k) => {
    if (r.rank < 2 || inGap(r, s, 4)) return
    for (const side of [-1, 1]) {
      const roll = createRng(hash(r.id, k, side, 21))
      const leafy = { villa: 0.85, gov: 0.8, park: 0.8, cbd: 0.6 }[mood] ?? 0.3
      if (!roll.chance(r.cls === 'raya' ? 0.72 : leafy)) continue
      const [x, z] = spot(side * (r.half + 0.75))
      if (!edge(x, z, 1.1) || deckIndex.dist(x, z) < 2 || tollIndex.dist(x, z) < 2) continue
      put('tree', x, z, { h: 9, s: roll.int(1, 65535), lean: 1 })
      block(x, z, 0, 0.22, 0.22, 4, 0, { thin: 1 })
    }
  })

  const parked = []
  const car = (k, x, z, yaw, seed) => {
    const [hx, hz, tall] = CARS[k]
    const b = turned(x, z, yaw, hx, hz, 0, tall - 0.1)
    if (b.x0 < ox + 0.1 || b.z0 < oz + 0.1 || b.x1 > ox + CHUNK_M - 0.1 || b.z1 > oz + CHUNK_M - 0.1) return
    if (!clear(x, z, hz + 0.4) || railIndex.dist(x, z) < hz + 1.5 || parked.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + hz + 0.5)) return
    parked.push([x, z, hz])
    L.boxes.push(b)
    put('car', x, z, { kind: k, c: createRng(seed).pick(PAINTS), yaw, h: tall, s: seed })
  }
  each(8.5, 3, (r, s, k) => {
    const roll = createRng(hash(r.id, k, region.epoch, region.seed, 22))
    const [a, pick, side] = [roll.next(), roll.next(), roll.chance(0.5) ? 1 : -1]
    const turn = roll.range(-0.05, 0.05)
    if (inGap(r, s, 6)) return
    if (r.cls === 'raya') {
      // whole blocks of the big roads are still jammed from the last evening
      const jam = hash(r.id, Math.floor(s / 85), 24) % 5 < 2
      if (a < 0.2) {
        const o = side * (r.half - 1.15)
        car(roll.weighted({ sedan: 6, taxi: 3, van: 3, angkot: 3, wreck: 2, bajaj: 1 }), ...spot(o), heading(o) + turn, roll.int(1, 65535))
      } else if (a < (jam ? 0.92 : 0.34)) {
        // left behind in the middle of the lanes
        const lane = side * (3.1 + Math.floor(pick * 2) * 3.2)
        const kinds = Math.abs(lane) < 4 ? { bus: 4, sedan: 4, wreck: 3 } : { sedan: 5, van: 2, wreck: 4, truck: 2, taxi: 2 }
        car(roll.weighted(kinds), ...spot(lane), heading(lane) + turn * 5, roll.int(1, 65535))
      }
    } else if (r.cls === 'jalan' && a < 0.26) {
      // all on one side of the block, so there is always a way past
      const o = (hash(r.id, Math.floor(s / 60)) % 2 ? 1 : -1) * (r.half - 1)
      car(roll.weighted({ sedan: 5, taxi: 1, van: 2, angkot: 4, wreck: 3, bajaj: 3, truck: r.cls === 'jalan' ? 0.7 : 0 }), ...spot(o), heading(o) + turn, roll.int(1, 65535))
    }
  })
  each(9, 1, (r, s, k) => {
    if (inGap(r, s, 3)) return
    const roll = createRng(hash(r.id, k, 23))
    const side = roll.chance(0.5) ? 1 : -1
    if (r.rank === 1) {
      const o = side * (r.half + 0.35)
      const t = roll.weighted({ none: 9, motor: 5, pot: 4, bags: 2, bin: 1 })
      const [x, z] = spot(o)
      if (t === 'none' || !mine(x, z, 0.6) || !dry(x, z, 1.4) || !clear(x, z, 0.35)) return
      put(t, x, z, { yaw: t === 'motor' ? heading(o) + roll.range(-0.3, 0.3) : facing(o), h: 1 })
      if (t === 'motor') block(x, z, heading(o), 0.25, 0.85, 0.95, 0, { thin: 1 })
      return
    }
    const busy = { market: 0.75, ruko: 0.7, kampung: 0.62, city: 0.5, house: 0.4 }[mood] ?? 0.25
    if (!roll.chance(busy)) return
    const o = side * (r.outer - 0.75)
    const [x, z] = spot(o)
    const t = roll.weighted({ cart: 4, tent: r.cls === 'raya' ? 3 : 1, motor: 5, bin: 2, bags: 2, pot: 2, sign: 2, hydrant: 1 })
    const [hx, hz, tall] = { cart: [0.85, 0.5, 1.7], tent: [1.5, 0.8, 1], motor: [0.25, 0.85, 0.95], bin: [0.25, 0.25, 1], bags: [0, 0, 0], pot: [0.3, 0.3, 0.7], sign: [0.06, 0.06, 2.6], hydrant: [0.16, 0.16, 0.8] }[t]
    if (!mine(x, z, 1.6) || !edge(x, z, Math.max(hx, hz) + 0.3) || roadIndex.dist(x, z) < hz) return
    const yaw = facing(o) + (t === 'motor' ? roll.range(-0.4, 0.4) : 0)
    put(t, x, z, { yaw, h: t === 'tent' ? 2.4 : tall })
    if (hx) block(x, z, yaw, hx, hz, tall, 0, { thin: 1 })
  })

  for (const [r, [from, to]] of linesIn(roadIndex, cx, cz)) {
    const seat = (s) => s >= from - 1 && s <= to + 1 && s >= 0 && s <= r.total && along(r, s, p)
    if (r.cls !== 'ramp' && r.cls !== 'ring') {
      for (const [a, b, rank] of r.gaps) {
        for (const [s, dir] of [[a - 1.6, 1], [b + 1.6, -1]]) {
          if (r.rank > 1 && rank > 1 && seat(s)) {
            const o = -dir * (r.half + 0.5)
            const [x, z] = spot(o)
            if (edge(x, z, 0.4)) {
              put('signal', x, z, { yaw: Math.atan2(-p.tx * dir, -p.tz * dir), h: 6, arm: r.cls === 'raya' ? 5 : 2.6 })
              block(x, z, 0, 0.12, 0.12, 5.6, 0, { thin: 1 })
            }
          }
        }
        for (const [s, dir] of [[a - 36, 1], [b + 36, -1]]) {
          if (r.cls !== 'raya' || rank < 2 || !seat(s) || !medianAt(r, s)) continue
          const [x, z] = spot(-dir * (r.half + 0.6))
          if (!edge(x, z, 0.5) || tollIndex.dist(x, z) < 6) continue
          put('gantry', x, z, { yaw: Math.atan2(-p.tx * dir, -p.tz * dir), h: 7.4, dir: [p.tx * dir, p.tz * dir] })
          block(x, z, 0, 0.18, 0.18, 7, 0, { thin: 1 })
        }
        if (r.rank === 1 && rank > 1) {
          for (const s of [a - 7, b + 7]) {
            if (!seat(s) || hash(r.id, Math.round(s)) % 5 > 1) continue
            const legs = [-1, 1].map((k) => spot(k * (r.half + 0.55)))
            if (!mine(p.x, p.z, 3.2) || !legs.every(([x, z]) => clear(x, z, 0.3) && dry(x, z, 1))) continue
            put('gapura', p.x, p.z, { yaw: Math.atan2(p.tx, p.tz), h: 5.2, half: r.half + 0.55 })
            for (const [x, z] of legs) block(x, z, Math.atan2(p.tx, p.tz), 0.32, 0.32, 4.4, 0, { thin: 1 })
          }
        }
      }
    }
    for (const [a, b] of r.cross) {
      for (const [s, dir] of [[a - 3.2, 1], [b + 3.2, -1]]) {
        if (!seat(s)) continue
        const [x, z] = spot(-dir * (r.half + 0.5))
        if (!mine(x, z, 0.3) || !clear(x, z, 0.4)) continue
        put('crossing', x, z, { yaw: Math.atan2(-p.tx * dir, -p.tz * dir), h: 4, arm: r.median ? r.half - 1.6 : r.half * 2 })
        block(x, z, 0, 0.2, 0.2, 3, 0, { thin: 1 })
      }
    }
  }
  for (const [r, [from, to]] of linesIn(trackIndex, cx, cz)) {
    for (let k = Math.ceil(from / 30); k * 30 <= to; k++) {
      along(r, k * 30, p)
      if (!mine(p.x, p.z)) continue
      const legs = [-1, 1].map((o) => spot(o * (RAIL_HALF + 0.35)))
      if (!legs.every(([x, z]) => mine(x, z, 0.2) && clear(x, z, 0.3) && roadIndex.dist(x, z, true) > 0.4 && riverIndex.dist(x, z) > 1)) continue
      put('catenary', p.x, p.z, { yaw: Math.atan2(p.tx, p.tz), h: 6.6, half: RAIL_HALF + 0.35 })
      for (const [x, z] of legs) block(x, z, 0, 0.14, 0.14, 6.4, 0, { thin: 1 })
    }
  }
}

function raster(L, ox, oz) {
  const tall = L.boxes.filter((b) => b.y1 > 1.5 && !b.thin)
  for (let j = 0; j < FINE; j++) {
    for (let i = 0; i < FINE; i++) {
      const [x, z] = [ox + (i + 0.5) * F, oz + (j + 0.5) * F]
      const at = j * FINE + i
      for (const b of tall) {
        if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue
        // walls lose half a metre, so the light in front of them is not cut off by their own steps
        const [dx, dz] = [x - b.mx, z - b.mz]
        const pad = Math.min(0.45, b.hx * 0.4, b.hz * 0.4)
        if (Math.abs(dx * b.c - dz * b.s) < b.hx - pad && Math.abs(dx * b.s + dz * b.c) < b.hz - pad && b.y0 < 5) L.vis[at] = Math.max(L.vis[at], b.y1)
      }
      if (L.rooms.some((b) => away(b, x, z) === 0)) L.cover[at] = 1
      else if (deckIndex.dist(x, z) < 0 || tollIndex.dist(x, z) < 0) L.cover[at] = 2
    }
  }
}

// what the grid of the robots looks like
function cells(L, ox, oz) {
  const near = L.boxes.filter((b) => b.y0 < 1.5 && b.y1 > 0.45 && !b.thin)
  const high = L.boxes.filter((b) => b.y1 > 2.6 && b.y0 < 5 && !b.thin)
  const hit = (x, z, r) => near.some((b) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && away(b, x, z) < r)
  const edge = L.kind === 1
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const [x, z] = [ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL]
      const at = j * N + i
      for (const b of high) if (x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1 && away(b, x, z) < 0.9) L.h[at] = Math.max(L.h[at], b.y1)
      if (L.rooms.some((b) => away(b, x, z) === 0)) {
        L.roof[at] = 1
        L.h[at] = 0
      }
      if (edge && (!inCity(x, z) || wallIndex.dist(x, z) < 1)) {
        L.nav[at] = 1
        L.h[at] = 30
      } else if (hit(x, z, TOUCH) || waterAt(x, z) < 0.9) L.nav[at] = 1
      if (L.nav[at]) continue
      if (hit(x - 1, z, 0.3) || hit(x - 2, z, 0.3)) L.links[at] |= 1
      if (hit(x, z - 1, 0.3) || hit(x, z - 2, 0.3)) L.links[at] |= 2
    }
  }
  // cells that hang together with a road, or else the largest patch
  const seen = new Uint8Array(N * N)
  let best = []
  const street = (at) => roadIndex.dist(ox + ((at % N) + 0.5) * CELL, oz + (((at / N) | 0) + 0.5) * CELL) < 0
  const linked = []
  for (let k = 0; k < N * N; k++) {
    if (seen[k] || L.nav[k]) continue
    const patch = [k]
    seen[k] = 1
    let road = false
    for (let n = 0; n < patch.length; n++) {
      const at = patch[n]
      const [x, z] = [at % N, (at / N) | 0]
      road ||= street(at)
      const go = (to, ok) => {
        if (!ok || seen[to] || L.nav[to]) return
        seen[to] = 1
        patch.push(to)
      }
      go(at - 1, x > 0 && !(L.links[at] & 1))
      go(at + 1, x < N - 1 && !(L.links[at + 1] & 1))
      go(at - N, z > 0 && !(L.links[at] & 2))
      go(at + N, z < N - 1 && !(L.links[at + N] & 2))
    }
    if (road) linked.push(...patch)
    if (patch.length > best.length) best = patch
  }
  for (const at of linked.length ? linked : best) L.reach[at] = 1
}

// loot rerolls every epoch, the camp included
function spread(L, region, D, ox, oz) {
  const rng = createRng(hash(region.seed, region.epoch, L.cx, L.cz, 2))
  const cell = (x, z) => {
    const [i, j] = [Math.floor((x - ox) / CELL), Math.floor((z - oz) / CELL)]
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i
  }
  const free = []
  for (let at = 0; at < N * N; at++) {
    if (!L.reach[at] || L.roof[at]) continue
    if (L.home && !L.start && !inBuildZone(L.cx * N + (at % N), L.cz * N + ((at / N) | 0))) continue
    free.push([ox + ((at % N) + 0.5) * CELL, oz + (((at / N) | 0) + 0.5) * CELL])
  }
  const faces = []
  for (const b of L.boxes) {
    if (b.thin || b.y0 > 0 || b.y1 < 3 || Math.min(b.hx, b.hz) < 1.2) continue
    for (const [nx, nz, half, off] of [[0, 1, b.hx, b.hz], [0, -1, b.hx, b.hz], [1, 0, b.hz, b.hx], [-1, 0, b.hz, b.hx]]) {
      for (let a = -half + 1.2; a <= half - 1.2; a += 2.6) {
        const [lx, lz] = [nx * off + (nx ? 0 : a), nz * off + (nz ? 0 : a)]
        faces.push([b.mx + lx * b.c + lz * b.s, b.mz - lx * b.s + lz * b.c, nx * b.c + nz * b.s, -nx * b.s + nz * b.c])
      }
    }
  }
  rng.shuffle(free)
  rng.shuffle(faces)
  const spots = []
  const lonely = (x, z, r) => !spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 2) && !L.boxes.some((b) => away(b, x, z) < r) && !L.rooms.some((b) => away(b, x, z) < 1)
  const table = L.home ? { pile: 6, crate: 1 } : D.loot
  let count = L.start ? 7 : L.home ? rng.int(1, 2) : Math.round(rng.int(...D.lootCount) * (parkAt(ox + 18, oz + 18) ? 0.5 : 1))
  while (count-- > 0) {
    const t = rng.weighted(table)
    const { face, depth = 0.6, size } = LOOT[t]
    for (let tries = 0; tries < 24; tries++) {
      if (face) {
        const f = faces.pop()
        if (!f) break
        const off = depth / 2 + 0.02
        const [x, z] = [f[0] + f[2] * off, f[1] + f[3] * off]
        const at = cell(f[0] + f[2] * 1.6, f[1] + f[3] * 1.6)
        if (at < 0 || !L.reach[at] || cell(x, z) < 0 || roadIndex.dist(x, z) < 0.6 || !lonely(f[0] + f[2] * (depth + 0.5), f[1] + f[3] * (depth + 0.5), 0.4)) continue
        spots.push([x, z])
        L.loot.push({ t, x: x - ox, z: z - oz, yaw: Math.atan2(f[2], f[3]) })
      } else {
        const f = free.pop()
        if (!f) break
        const [x, z] = [f[0] + rng.range(-0.8, 0.8), f[1] + rng.range(-0.8, 0.8)]
        if (!lonely(x, z, size ? size[0] + 0.5 : 0.5) || waterAt(x, z) < 1) continue
        spots.push([x, z])
        L.loot.push({ t, x: x - ox, z: z - oz, yaw: rng.next() * 6.28 })
      }
      break
    }
  }
}
export { heightOf }
