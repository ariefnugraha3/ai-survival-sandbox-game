import * as THREE from 'three'
import { ITEMS } from '../data/items.js'
import { LOOT } from '../data/loot.js'
import { InstancePool } from '../procedural/InstancePool.js'
import { lootModels } from '../procedural/models.js'
import { turned } from './collision.js'
import { CHUNK_M, WORLD, toCell } from './grid.js'

const light = new THREE.Vector3()

export class LootSystem {
  constructor(g) {
    this.g = g
    this.pools = {}
    for (const [type, make] of Object.entries(lootModels)) this.pools[type] = new InstancePool(g.scene, make(g.quality.simple), g.world.propMaterial, type === 'pile' || type === 'crate' ? 128 : 72)
    this.active = new Map()
    this.taken = new Set()
    this.bags = []
    this.marked = new Set()
    this.queue = []
  }

  reset(taken = [], bags = []) {
    for (const o of this.active.values()) this.detach(o)
    this.active.clear()
    this.marked.clear()
    this.queue.length = 0
    this.taken = new Set(taken)
    this.bags = []
    for (const b of bags) this.dropBag(b.x, b.z, b.items)
    this.dirty = true
  }

  // follows the player chunk by chunk
  sync(cx, cz) {
    const reach = 2
    for (const [key, o] of this.active) {
      if (o.t === 'bag' || Math.max(Math.abs(o.cx - cx), Math.abs(o.cz - cz)) <= reach) continue
      this.detach(o)
      this.active.delete(key)
    }
    this.queue.length = 0
    for (let j = cz - reach; j <= cz + reach; j++) for (let i = cx - reach; i <= cx + reach; i++) this.queue.push([i, j, Math.max(Math.abs(i - cx), Math.abs(j - cz))])
    this.queue.sort((a, b) => a[2] - b[2])
    while (this.queue[0]?.[2] <= 1) this.unpack(...this.queue.shift())
    this.dirty = true
  }

  unpack(i, j) {
    this.g.world.layout(i, j)?.loot.forEach((l, n) => {
      const key = (j * WORLD + i) * 64 + n
      if (this.active.has(key) || this.taken.has(key)) return
      this.attach({ key, cx: i, cz: j, t: l.t, x: l.x + i * CHUNK_M, z: l.z + j * CHUNK_M, yaw: l.yaw })
      this.dirty = true
    })
  }

  attach(o) {
    const { size } = LOOT[o.t]
    o.y = this.g.build?.floorAt(o.x, o.z) || this.g.world.groundAt(o.x, o.z)
    if (size) {
      o.box = turned(o.x, o.z, o.yaw, size[0], size[2], 0, size[1], { owner: { loot: o } })
      this.g.world.addBox(o.box)
    }
    this.shut(o, true)
    this.active.set(o.key, o)
  }

  detach(o) {
    if (o.box) this.g.world.removeBox(o.box)
    this.shut(o, false)
  }

  // robots stay out of the doorway of a locked shop
  shut(o, on) {
    if (o.t !== 'steeldoor') return
    const [s, c] = [Math.sin(o.yaw), Math.cos(o.yaw)]
    for (const a of [-1.3, 0, 1.3]) for (const d of [0, -1.6]) this.g.world.setBlocked(toCell(o.x + a * c + d * s), toCell(o.z - a * s + d * c), on)
  }

  dropBag(x, z, items) {
    const bag = { key: `bag${this.bags.length}-${Math.random()}`, t: 'bag', x, z, yaw: 0, items }
    this.bags.push(bag)
    this.attach(bag)
    this.dirty = true
  }

  // robots leave a wreck that has to be dismantled like any other
  dropCarcass(x, z, type) {
    const roll = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
    const items = type === 'drone' ? { battery: roll(1, 2), scrap: roll(1, 3) } : { scrap: roll(5, 9), copper: roll(1, 3) }
    if (Math.random() < (type === 'drone' ? 0.4 : 0.7)) items.chip = 1
    if (type === 'sweeper' && Math.random() < 0.4) items.valve = 1
    this.attach({ key: `wreck${Math.random()}`, t: 'carcass', x, z, yaw: Math.random() * 6, items, cx: Math.floor(x / CHUNK_M), cz: Math.floor(z / CHUNK_M) })
    this.dirty = true
  }

  aim(eye, dir) {
    let best = null
    let score = 0.8
    for (const o of this.active.values()) {
      const def = LOOT[o.t]
      const dx = o.x - eye.x
      const dz = o.z - eye.z
      if (dx * dx + dz * dz > 14) continue
      const mid = def.size ? def.size[1] * 0.55 : o.t === 'panel' ? 1.45 : o.t === 'valve' ? 1.2 : 0.25
      const dy = o.y + mid - eye.y
      const d = Math.hypot(dx, dy, dz)
      if (d > 3.3) continue
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / d + (def.size ? 0.06 : 0)
      if (dot > score) {
        score = dot
        best = o
      }
    }
    if (!best) return null
    const ray = this.g.world.raycast(eye, dir, 3.3)
    if (ray.owner?.loot) return ray.owner.loot
    const blocked = !this.g.world.sees(eye, { x: best.x + Math.sin(best.yaw) * 0.4 * (LOOT[best.t].face ? 1 : 0), y: best.y + 0.4, z: best.z + Math.cos(best.yaw) * 0.4 * (LOOT[best.t].face ? 1 : 0) })
    return blocked && !best.box ? null : best
  }

  collect(o) {
    const { g } = this
    const def = LOOT[o.t]
    const got = {}
    if (o.items) {
      Object.assign(got, o.items)
      if (o.t === 'bag') this.bags.splice(this.bags.indexOf(o), 1)
    } else {
      for (const [id, [a, b]] of Object.entries(def.drops)) got[id] = a + Math.floor(Math.random() * (b - a + 1))
      for (const [id, chance] of Object.entries(def.extra ?? {})) if (Math.random() < chance) got[id] = (got[id] ?? 0) + (id.startsWith('ammo_') ? (id === 'ammo_rocket' ? 1 : 10) : 1)
      this.taken.add(o.key)
    }
    this.detach(o)
    this.active.delete(o.key)
    this.marked.delete(o.key)
    this.dirty = true
    for (const [id, n] of Object.entries(got)) g.inventory.add(id, n)
    g.toast(Object.entries(got).map(([id, n]) => `+${n} ${ITEMS[id].name}`).join('   '), 'good')
    g.fx.sparks(o.x, o.y + 0.6, o.z, 8)
    g.audio.ui('pick')
  }

  scan(x, z, radius) {
    let n = 0
    for (const o of this.active.values()) {
      if (Math.hypot(o.x - x, o.z - z) > radius) continue
      this.marked.add(o.key)
      n++
    }
    return n
  }

  update() {
    // the outer chunks follow one per frame
    if (this.queue.length) this.unpack(...this.queue.shift())
    if (!this.dirty) return
    this.dirty = false
    for (const pool of Object.values(this.pools)) pool.begin()
    // lighting is baked a few items per frame, the rest shows up on the next ones
    let budget = 10
    for (const o of this.active.values()) {
      if (!o.light) {
        if (budget-- <= 0) {
          this.dirty = true
          continue
        }
        o.light = this.g.world.lightAt(o.x, 1, o.z, light).clone()
      }
      this.pools[o.t].add(o.x, o.y, o.z, o.yaw, o.light)
    }
    for (const pool of Object.values(this.pools)) pool.end()
  }
}
