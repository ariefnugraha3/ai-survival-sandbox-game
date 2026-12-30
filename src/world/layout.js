import { createRng, hash, hash01 } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { LOOT } from '../data/loot.js'
import { CELL, CHUNK as N, GROUND_FLOOR, HOME, STOREY, WORLD, inBuildZone, isHome } from './grid.js'
import { EDGE } from './region.js'

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const CONTAINER_H = 2.6

// pure and deterministic: runs on the main thread for gameplay and in the worker for meshes
export function generateLayout(region, cx, cz) {
  const home = isHome(cx, cz)
  const start = cx === HOME && cz === HOME
  const rng = createRng(hash(region.seed, home ? 0 : region.epoch, cx, cz, 1))
  const district = region.district(cx, cz)
  const D = DISTRICTS[district]
  const L = {
    cx, cz, district, gas: region.gas(cx, cz),
    h: new Float32Array(N * N), roof: new Uint8Array(N * N), flat: new Uint8Array(N * N),
    // nav: closed to robots but with its own tight collider, vis: height as seen by light and distance
    nav: new Uint8Array(N * N), vis: new Float32Array(N * N),
    props: [], lamps: [], loot: [], hazards: [], boxes: [], quads: [],
    home, start, hall: false,
  }

  const add = (t, x, z, w, d, h, extra) => L.props.push({ t, x, z, w, d, h, s: rng.int(1, 65535), ...extra })
  const solid = (t, x, z, w, d, h, extra) => {
    for (let j = z; j < z + d; j++) {
      for (let i = x; i < x + w; i++) {
        L.h[j * N + i] = h
        if (t === 'wall' || t === 'block') L.flat[j * N + i] = 1
      }
    }
    add(t, x, z, w, d, h, extra)
  }
  const box = (x, z, r, y1, y0 = 0) => L.boxes.push({ x0: x - r, y0, z0: z - r, x1: x + r, y1, z1: z + r })
  const lamp = (x, y, z, r, kind = 'none', c = rng.pick(D.lamps), gain = 1) => {
    L.lamps.push({ x, y, z, r, kind, c: c.map((v) => v * gain), s: rng.next() })
    if (kind === 'pole') box(x, z, 0.16, y)
  }
  const steam = (x, z) => L.hazards.push({ t: 'steam', x, z, phase: rng.next() * 6 })

  const tall = 6 + rng.int(0, 2)
  if (!start) solid('column', 0, 0, 1, 1, 16 + rng.int(0, 10))
  const edge = (type, vertical) => {
    const run = (from, len) => (vertical ? solid('wall', 0, from, 1, len, tall) : solid('wall', from, 0, len, 1, tall))
    if (type === EDGE.CLOSED) run(1, 11)
    if (type === EDGE.GATE) {
      run(1, 4)
      run(8, 4)
      if (vertical) add('gate', 0, 5, 1, 3, tall, { v: 1 })
      else add('gate', 5, 0, 3, 1, tall, { v: 0 })
    }
  }
  edge(region.west(cx, cz), true)
  edge(region.north(cx, cz), false)
  const lastX = cx === WORLD - 1
  const lastZ = cz === WORLD - 1
  if (lastX) solid('wall', 11, 0, 1, 12, tall)
  if (lastZ) solid('wall', 0, 11, 12, 1, tall)

  const modules = {
    empty(x, z) {
      add('debris', x, z, 4, 4, 0)
    },
    yard(x, z) {
      for (let i = rng.int(1, 3); i > 0; i--) solid('rubble', x + rng.int(0, 3), z + rng.int(0, 3), 1, 1, 0.7)
      add('debris', x, z, 4, 4, 0)
    },
    block(x, z) {
      solid('block', x, z, 4, 4, 8 + rng.int(0, 12))
    },
    room(x, z, laneX) {
      const h = 4.2
      const doorZ = z + rng.int(1, 2)
      const inner = laneX === x ? x + 3 : x
      solid('wall', x, z, 4, 1, h, { low: 1 })
      solid('wall', x, z + 3, 4, 1, h, { low: 1 })
      solid('wall', inner, z + 1, 1, 2, h, { low: 1 })
      solid('wall', laneX, doorZ === z + 1 ? z + 2 : z + 1, 1, 1, h, { low: 1 })
      add('roof', x, z, 4, 4, h)
      for (let j = z; j < z + 4; j++) for (let i = x; i < x + 4; i++) L.roof[j * N + i] = 1
      const mid = (inner === x ? x + 2 : x + 2) * CELL
      lamp(mid, 3.7, (z + 2) * CELL, 7, 'ceiling')
      const out = inner === x ? 1 : -1
      const locked = !home && rng.chance(0.55)
      if (locked) L.loot.push({ t: 'steeldoor', x: (laneX + 0.5) * CELL, z: (doorZ + 0.5) * CELL, yaw: Math.PI / 2 })
      const wallX = inner === x ? (x + 1) * CELL + 0.62 : (x + 3) * CELL - 0.62
      L.loot.push({ t: locked ? 'vault' : 'locker', x: wallX, z: (z + 1.5) * CELL, yaw: (out * Math.PI) / 2 })
      L.loot.push({ t: rng.chance(0.5) ? 'crate' : 'locker', x: wallX, z: (z + 2.5) * CELL, yaw: (out * Math.PI) / 2 })
    },
    containers(x, z) {
      for (let row = 0; row < 4; row++) {
        if (rng.chance(0.28)) continue
        const n = home ? 1 : rng.weighted({ 1: 5, 2: 4, 3: 1 }) * 1
        solid('container', x + rng.int(0, 2), z + row, 2, 1, CONTAINER_H * n, { n })
      }
    },
    turbine(x, z) {
      solid('turbine', x, z + 1, 4, 2, 4.8)
      lamp((x + 2) * CELL, 2, (z + 0.6) * CELL, 7, 'none', D.accent, 0.7)
      steam((x + rng.range(0.6, 3.4)) * CELL, (z + 3.5) * CELL)
    },
    pipes(x, z) {
      for (const [i, j] of rng.pick([[[0, 0], [2, 0], [1, 2], [3, 3]], [[1, 0], [3, 1], [0, 2], [2, 3]], [[0, 1], [2, 1], [0, 3], [3, 3]]])) solid('pipes', x + i, z + j, 1, 1, 9 + rng.int(0, 5))
      if (district === 1) steam((x + 1.5) * CELL, (z + 1.5) * CELL)
    },
    boiler(x, z) {
      const flip = rng.chance(0.5) ? 2 : 0
      solid('tank', x + flip, z, 2, 2, 7 + rng.int(0, 2), { hot: 1 })
      solid('tank', x + 2 - flip, z + 2, 2, 2, 6 + rng.int(0, 3), { hot: 1 })
      lamp((x + 1 + flip) * CELL, 1.4, (z + 2.15) * CELL, 7, 'none', [1, 0.38, 0.08], 1.1)
      steam((x + 2) * CELL, (z + 2) * CELL)
    },
    shelves(x, z) {
      solid('shelf', x, z, 4, 1, 5)
      solid('shelf', x, z + 2, 4, 1, 5)
    },
    assembly(x, z) {
      solid('conveyor', x, z + 1, 4, 1, 0.9)
      for (const i of rng.pick([[1], [0, 3], [2]])) {
        solid('armbase', x + i, z + 2, 1, 1, 1.2)
        L.hazards.push({ t: 'arm', x: (x + i + 0.5) * CELL, z: (z + 2.5) * CELL, phase: rng.next() * 6.28 })
      }
    },
    tanks(x, z) {
      const flip = rng.chance(0.5) ? 2 : 0
      solid('tank', x + flip, z, 2, 2, 5 + rng.int(0, 4))
      solid('tank', x + 2 - flip, z + 2, 2, 2, 5 + rng.int(0, 4))
    },
    chillers(x, z) {
      solid('chiller', x, z, 1, 4, 3.6)
      solid('chiller', x + 2, z, 1, 4, 3.6)
    },
    canal(x, z) {
      add('canal', x, z + 1, 4, 2, 0)
      lamp((x + 1) * CELL, 0.5, (z + 2) * CELL, 7, 'none', D.accent, 0.8)
      lamp((x + 3) * CELL, 0.5, (z + 2) * CELL, 7, 'none', D.accent, 0.8)
    },
  }
  const halls = {
    reactor() {
      solid('reactor', 3, 3, 6, 6, 26)
      for (const [x, z] of [[2.6, 6], [9.4, 6], [6, 2.6], [6, 9.4]]) lamp(x * CELL, 5, z * CELL, 15, 'none', D.accent, 1.3)
    },
    turbines() {
      solid('turbine', 3, 3, 6, 2, 6)
      solid('turbine', 3, 7, 6, 2, 6)
      lamp(18, 2, 18, 12, 'none', D.accent, 0.9)
      steam(13, 17.5)
      steam(24, 18.5)
    },
    tower() {
      solid('tower', 3, 3, 6, 6, 42 + rng.int(0, 22))
      for (const [x, z] of [[2.7, 4.5], [9.3, 7.5], [4.5, 9.3], [7.5, 2.7]]) lamp(x * CELL, 4, z * CELL, 11, 'wall')
    },
    crane() {
      add('crane', 2, 3, 8, 6, 12)
      for (const x of [2.5, 9.5]) for (const z of [3.5, 8.5]) box(x * CELL, z * CELL, 0.45, 12)
      for (const row of [3, 5, 7]) if (rng.chance(0.85)) solid('container', rng.int(3, 7), row, 2, 1, CONTAINER_H * rng.int(1, 3), { n: 0 })
      for (const p of L.props) if (p.t === 'container' && !p.n) p.n = Math.round(p.h / CONTAINER_H)
      lamp(18, 10.5, 18, 17, 'hang', D.lamps[0], 1.2)
    },
    tankfarm() {
      for (const [x, z] of [[3, 3], [7, 3], [3, 7], [7, 7]]) solid('tank', x, z, 2, 2, 7 + rng.int(0, 3))
      add('canal', 5, 3, 2, 6, 0)
      lamp(18, 0.6, 13, 9, 'none', D.accent, 0.9)
      lamp(18, 0.6, 23, 9, 'none', D.accent, 0.9)
    },
  }

  const isHall = !lastX && !lastZ && rng.chance(D.hallChance)
  L.hall = isHall && !start
  if (start) {
    for (const [x, z] of [[4.5, 4.5], [31.5, 4.5], [4.5, 31.5], [31.5, 31.5]]) lamp(x, 5.2, z, 15, 'pole', D.lamps[0], 0.9)
    add('debris', 1, 1, 10, 10, 0)
  } else if (isHall) {
    halls[rng.weighted(D.halls)]()
    for (const [x, z] of rng.shuffle([[5, 5], [32, 5], [5, 32], [32, 32]]).slice(0, 3)) lamp(x, 5, z, 13, 'pole')
    add('debris', 1, 1, 2, 10, 0)
  } else {
    for (const x of [1, 8]) {
      for (const z of [1, 8]) {
        const laneX = x === 1 ? 4 : 8
        if ((lastX && x === 8) || (lastZ && z === 8)) continue
        const name = rng.weighted(D.quads)
        modules[name](x, z, laneX)
        L.quads.push({ x, z, name })
        if (name === 'block' || name === 'room') lamp(x === 1 ? 15.35 : 23.65, 3.6, (z + 2) * CELL, 11, 'wall')
        else if (rng.chance(0.8)) lamp(x === 1 ? 15.4 : 23.6, 5, z === 1 ? 14.6 : 24.4, 13, 'pole')
      }
    }
    if (rng.chance(0.4)) add('catwalk', 0, 6, 12, 1, 6.6)
    if (rng.chance(0.55)) add('overpipes', rng.pick([5, 7]), 0, 1, 12, 5.4)
    if (district === 1) for (let i = rng.int(1, 3); i > 0; i--) steam(rng.range(16, 23), rng.pick([rng.range(4, 12), rng.range(26, 34)]))
  }

  dressStreets(L, region)

  const reach = new Uint8Array(N * N)
  const queue = [[6, 6], [1, 6], [6, 1], [2, 2]].filter(([x, z]) => !L.h[z * N + x] && !L.nav[z * N + x]).slice(0, 1)
  for (const [x, z] of queue) reach[z * N + x] = 1
  for (let k = 0; k < queue.length; k++) {
    for (const [dx, dz] of DIRS) {
      const x = queue[k][0] + dx
      const z = queue[k][1] + dz
      const i = z * N + x
      if (x < 0 || z < 0 || x >= N || z >= N || reach[i] || L.h[i] || L.nav[i]) continue
      reach[i] = 1
      queue.push([x, z])
    }
  }
  L.reach = reach

  // loot rerolls every epoch, the home sector included
  const lr = createRng(hash(region.seed, region.epoch, cx, cz, 2))
  const free = []
  const faces = []
  for (const [x, z] of queue) {
    if (L.roof[z * N + x]) continue
    free.push([x, z])
    for (const [dx, dz] of DIRS) {
      const i = (z + dz) * N + x + dx
      if (x + dx >= 0 && z + dz >= 0 && x + dx < N && z + dz < N && L.flat[i] && L.h[i] > 3) faces.push([x, z, dx, dz])
    }
  }
  lr.shuffle(free)
  lr.shuffle(faces)
  const taken = new Set()
  const table = start ? { pile: 1 } : D.loot
  let count = start ? 7 : lr.int(...D.lootCount)
  while (count-- > 0) {
    const t = lr.weighted(table)
    const list = LOOT[t].face ? faces : free
    let spot
    do spot = list.pop()
    while (spot && taken.has(spot[1] * N + spot[0]))
    if (!spot) continue
    const [x, z, dx, dz] = spot
    taken.add(z * N + x)
    if (LOOT[t].face) {
      const off = CELL / 2 - LOOT[t].depth / 2 - 0.02
      L.loot.push({ t, x: (x + 0.5) * CELL + dx * off, z: (z + 0.5) * CELL + dz * off, yaw: Math.atan2(-dx, -dz) })
    } else {
      L.loot.push({ t, x: (x + 0.5) * CELL + lr.range(-0.8, 0.8), z: (z + 0.5) * CELL + lr.range(-0.8, 0.8), yaw: lr.next() * 6.28 })
    }
  }
  return L
}

const CAR = { sedan: [0.93, 2.35, 1.42], taxi: [0.93, 2.35, 1.42], van: [1, 2.55, 2.1], wreck: [0.93, 2.35, 1.3] }
const PAINTS = [[0.05, 0.05, 0.055], [0.52, 0.53, 0.54], [0.62, 0.6, 0.55], [0.32, 0.06, 0.05], [0.07, 0.12, 0.22], [0.1, 0.17, 0.13], [0.24, 0.2, 0.15], [0.3, 0.32, 0.34], [0.42, 0.33, 0.2]]
const LAMP_OFF = 3.4

// turns the bare plan into streets: building heights, parked cars, signals, trains.
// it draws from its own random stream so the plan underneath stays the same
function dressStreets(L, region) {
  const { cx, cz, home, start, hall } = L
  const r = createRng(hash(region.seed, home ? 0 : region.epoch, cx, cz, 4))
  const set = (x, z, w, d, key, v) => {
    for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) L[key][j * N + i] = v
  }
  const post = (x, z, size, y1) => L.boxes.push({ x0: x - size, y0: 0, z0: z - size, x1: x + size, y1, z1: z + size })
  const put = (t, x, z, extra) => L.props.push({ t, x, z, w: 0, d: 0, h: 0, s: r.int(1, 65535), ...extra })

  for (const p of L.props) {
    if (home) break
    if (p.t === 'wall' && !p.low) {
      p.h = GROUND_FLOOR + STOREY * r.int(1, 4)
      set(p.x, p.z, p.w, p.d, 'h', p.h)
      // a closed road is blocked by stacked containers, not by a house
      if (Math.max(p.w, p.d) > 8) {
        p.split = 1
        p.w > p.d ? set(5, p.z, 3, 1, 'h', 5.2) : set(p.x, 5, 1, 3, 'h', 5.2)
      }
    } else if (p.t === 'block') {
      p.h = GROUND_FLOOR + STOREY * (r.chance(0.18) ? r.int(8, 12) : r.int(2, 6))
      set(p.x, p.z, p.w, p.d, 'h', p.h)
    } else if (p.t === 'roof') p.up = r.chance(0.25) ? 0 : r.int(1, 5)
    else if (p.t === 'gate') p.h = 8
  }
  L.vis.set(L.h)
  for (const p of L.props) if (p.t === 'roof') set(p.x, p.z, p.w, p.d, 'vis', GROUND_FLOOR + STOREY * (p.up ?? 0) + 0.6)

  // trains used to run along a few whole rows of the map
  const rail = !home && !hall && hash01(region.seed, cz, 41) < 0.26
  L.props = L.props.filter((p) => p.t !== 'catwalk' && (p.t !== 'overpipes' || L.district === 1 || r.chance(0.2)))
  if (rail) {
    put('rail', 0, 0, { h: 7.5 })
    for (const x of [4.5, 14.2, 24.8, 31.5]) for (const z of [15.5, 23.5]) post(x, z, 0.2, 6)
  }
  if (start) return

  const free = (x, z) => !L.h[z * N + x] && !L.nav[z * N + x] && !L.roof[z * N + x]
  const car = (x, z, alongZ, px, pz) => {
    const cells = alongZ ? [[x, z], [x, z + 1]] : [[x, z], [x + 1, z]]
    if (!cells.every(([i, j]) => free(i, j) && !(home && inBuildZone(cx * N + i, cz * N + j)))) return
    if (L.hazards.some((h) => Math.hypot(h.x - px, h.z - pz) < 3.6)) return
    const kind = r.weighted({ sedan: 52, taxi: 16, van: 15, wreck: 17 })
    const [half, long, tall] = CAR[kind]
    const flip = r.chance(0.5) ? Math.PI : 0
    put('car', px, pz, { kind, c: r.pick(PAINTS), yaw: (alongZ ? 0 : Math.PI / 2) + flip + r.range(-0.05, 0.05), h: tall })
    for (const [i, j] of cells) L.nav[j * N + i] = 1
    const [w, d] = alongZ ? [half, long] : [long, half]
    L.boxes.push({ x0: px - w, y0: 0, z0: pz - d, x1: px + w, y1: tall - 0.12, z1: pz + d })
  }
  for (const near of [5, 7]) {
    const curb = near === 5 ? 17.3 : 21.7
    for (const far of [r.int(1, 2), r.int(9, 10)]) {
      const mid = (far + 1) * CELL
      if (r.chance(home ? 0.5 : 0.46)) car(near, far, true, curb, mid + r.range(-0.4, 0.4))
      if (r.chance(home ? 0.5 : 0.46)) car(far, near, false, mid + r.range(-0.4, 0.4), curb)
    }
  }
  for (const q of L.quads) {
    if (home || q.name !== 'empty') continue
    q.lot = r.pick(['park', 'park', 'court', 'green'])
    if (q.lot === 'park') for (const j of [0, 1, 3]) if (r.chance(0.6)) car(q.x + (r.chance(0.5) ? 0 : 2), q.z + j, false, (q.x + (r.chance(0.5) ? 1 : 1.4)) * CELL + r.range(-0.3, 0.3), (q.z + j + 0.5) * CELL)
  }

  const small = (t, x, z, size, y1, extra) => {
    if (L.lamps.some((l) => l.kind === 'pole' && Math.hypot(l.x - x, l.z - z) < 1)) return
    put(t, x, z, extra)
    if (size) post(x, z, size, y1)
  }
  if (!home && !hall && r.chance(0.6)) for (const [x, z, yaw] of [[15.6, 15.6, 0], [23.4, 23.4, Math.PI]]) small('signal', x, z, 0.12, 3.4, { yaw })
  for (const at of [15.55, 23.45]) {
    for (const span of [[3.5, 13], [26, 34]]) {
      if (hall) continue
      for (const flip of [false, true]) {
        if (!r.chance(0.55)) continue
        const along = r.range(...span)
        const [x, z] = flip ? [along, at] : [at, along]
        const t = r.weighted({ hydrant: 3, bin: 4, mail: 2, papers: 2, meter: 4, bags: 4 })
        small(t, x, z, { hydrant: 0.2, bin: 0.26, mail: 0.28, papers: 0.26, meter: 0.06, bags: 0 }[t], { hydrant: 0.8, bin: 1, mail: 1.3, papers: 1.1, meter: 1.3 }[t] ?? 0, { yaw: (flip ? 0 : Math.PI / 2) + (at < 20 ? 0 : Math.PI) })
      }
    }
  }
  if (home) return
  for (const q of L.quads) {
    const open = q.name === 'yard' || q.name === 'empty'
    if (!open) continue
    const [x, z] = [(q.x + 2) * CELL, (q.z + 2) * CELL]
    if (r.chance(0.4)) {
      const yaw = r.pick([0, Math.PI / 2])
      const legs = [-2.6, 2.6].map((o) => (yaw ? [x, z + o] : [x + o, z]))
      if (legs.every(([a, b]) => free(Math.floor(a / CELL), Math.floor(b / CELL)))) {
        put('billboard', x, z, { yaw, h: 10 })
        legs.forEach(([a, b]) => post(a, b, 0.18, 6))
      }
    }
    for (let i = q.lot === 'green' ? 4 : 1; i > 0; i--) {
      const [a, b] = [q.x + r.int(0, 3), q.z + r.int(0, 3)]
      const [tx, tz] = [(a + r.range(0.2, 0.8)) * CELL, (b + r.range(0.2, 0.8)) * CELL]
      if (free(a, b) && !L.lamps.some((l) => Math.hypot(l.x - tx, l.z - tz) < LAMP_OFF)) small('tree', tx, tz, 0.16, 3)
    }
  }
  const high = (i, j) => L.vis[j * N + i] > 7
  for (const z of [2, 10]) if (r.chance(0.6) && high(4, z) && high(8, z)) put('wires', 0, (z + 0.5) * CELL)
}
