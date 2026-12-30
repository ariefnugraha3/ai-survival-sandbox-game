import { createRng, hash } from '../core/rng.js'
import { DISTRICTS } from '../data/districts.js'
import { LOOT } from '../data/loot.js'
import { CELL, CHUNK as N, HOME, WORLD, isHome } from './grid.js'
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
    props: [], lamps: [], loot: [], hazards: [], boxes: [],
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
        if (name === 'block' || name === 'room') lamp(x === 1 ? 15.35 : 23.65, 3.6, (z + 2) * CELL, 11, 'wall')
        else if (rng.chance(0.8)) lamp(x === 1 ? 15.4 : 23.6, 5, z === 1 ? 14.6 : 24.4, 13, 'pole')
      }
    }
    if (rng.chance(0.4)) add('catwalk', 0, 6, 12, 1, 6.6)
    if (rng.chance(0.55)) add('overpipes', rng.pick([5, 7]), 0, 1, 12, 5.4)
    if (district === 1) for (let i = rng.int(1, 3); i > 0; i--) steam(rng.range(16, 23), rng.pick([rng.range(4, 12), rng.range(26, 34)]))
  }

  const reach = new Uint8Array(N * N)
  const queue = [[6, 6], [1, 6], [6, 1], [2, 2]].filter(([x, z]) => !L.h[z * N + x]).slice(0, 1)
  for (const [x, z] of queue) reach[z * N + x] = 1
  for (let k = 0; k < queue.length; k++) {
    for (const [dx, dz] of DIRS) {
      const x = queue[k][0] + dx
      const z = queue[k][1] + dz
      const i = z * N + x
      if (x < 0 || z < 0 || x >= N || z >= N || reach[i] || L.h[i]) continue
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
