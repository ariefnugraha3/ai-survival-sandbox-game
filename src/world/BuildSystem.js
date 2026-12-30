import * as THREE from 'three'
import { ITEMS } from '../data/items.js'
import { InstancePool } from '../procedural/InstancePool.js'
import { buildingModels } from '../procedural/models.js'
import { EDGE_NORTH, EDGE_WEST } from './World.js'
import { bodyFits } from './collision.js'
import { CELL, LEVEL_H, cellMid, inBuildZone, toCell } from './grid.js'

export const SAFE_RADIUS = 18
const EDGE_TYPES = new Set(['wall', 'door', 'window', 'fence'])
const SOLID_CELL = new Set(['stairs', 'turret', 'workbench', 'generator'])
const FLOOR_TOP = 0.14
const MAX_LEVEL = 3
const TURRET = { range: 22, close: 9, damage: 13, delay: 0.4, turn: 5 }

// collider parts in local space: x0, y0, z0, x1, y1, z1
const PARTS = {
  floor: [[-1.5, -0.1, -1.5, 1.5, FLOOR_TOP, 1.5]],
  wall: [[-1.5, 0, -0.1, 1.5, 3, 0.1]],
  door: [[-1.5, 0, -0.1, -0.75, 3, 0.1], [0.75, 0, -0.1, 1.5, 3, 0.1], [-0.75, 2.5, -0.1, 0.75, 3, 0.1]],
  window: [[-1.5, 0, -0.1, 1.5, 1, 0.1], [-1.5, 2.2, -0.1, 1.5, 3, 0.1], [-1.5, 1, -0.1, -1, 2.2, 0.1], [1, 1, -0.1, 1.5, 2.2, 0.1]],
  fence: [[-1.5, 0, -0.06, 1.5, 0.94, 0.06]],
  stairs: Array.from({ length: 6 }, (_, i) => [-1.4, 0, -1.5 + i * 0.5, 1.4, (i + 1) * 0.5, -1 + i * 0.5]),
  turret: [[-0.4, 0, -0.4, 0.4, 1.5, 0.4]],
  workbench: [[-1.1, 0, -0.5, 1.1, 1.1, 0.5]],
  generator: [[-1.15, 0, -0.75, 1.15, 1.3, 0.75]],
  emp: [],
  steamtrap: [],
}
const LEAF = [-0.75, 0, -0.06, 0.75, 2.5, 0.06]
const MODEL = { door: 'doorframe', turret: 'turretbase' }

const v = new THREE.Vector3()
const muzzle = new THREE.Vector3()

const slotOf = (type) => (EDGE_TYPES.has(type) ? 'edge' : type === 'floor' ? 'floor' : 'cell')
const keyOf = (slot, gx, gz, level, side = 0) => `${slot}:${gx}:${gz}:${level}:${side}`

export class BuildSystem {
  constructor(g) {
    this.g = g
    this.pieces = new Map()
    this.pools = {}
    const caps = { floor: 260, wall: 320, window: 120, doorframe: 60, doorleaf: 60, fence: 200, stairs: 40 }
    for (const [name, make] of Object.entries(buildingModels)) this.pools[name] = new InstancePool(g.scene, make(g.quality.simple), g.world.propMaterial, caps[name] ?? 40)
    this.ghostMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false })
    this.ghosts = {}
    for (const type of Object.keys(PARTS)) {
      const mesh = new THREE.Mesh(this.pools[MODEL[type] ?? type].mesh.geometry, this.ghostMaterial)
      mesh.visible = false
      mesh.renderOrder = 7
      g.scene.add(mesh)
      this.ghosts[type] = mesh
    }
    this.rot = 0
  }

  reset(saved = []) {
    for (const p of this.pieces.values()) this.unlink(p)
    this.pieces.clear()
    this.generator = null
    for (const s of saved) this.insert({ ...s })
    this.dirty = true
  }

  serialize() {
    return [...this.pieces.values()].map(({ type, gx, gz, level, side, rot, open, on, hp }) => ({ type, gx, gz, level, side, rot, open, on, hp }))
  }

  get(slot, gx, gz, level, side) {
    return this.pieces.get(keyOf(slot, gx, gz, level, side))
  }

  floorAt(x, z) {
    return this.get('floor', toCell(x), toCell(z), 0) ? FLOOR_TOP : 0
  }

  place(p) {
    const { x, y, z, yaw } = this.pose(p)
    p.x = x
    p.y = y
    p.z = z
    p.yaw = yaw
  }

  pose({ type, gx, gz, level, side, rot }) {
    const y = level * LEVEL_H
    if (EDGE_TYPES.has(type)) return side === EDGE_WEST ? { x: gx * CELL, y, z: cellMid(gz), yaw: Math.PI / 2 } : { x: cellMid(gx), y, z: gz * CELL, yaw: 0 }
    const raised = type !== 'floor' && this.get('floor', gx, gz, level) ? FLOOR_TOP : 0
    return { x: cellMid(gx), y: y + raised, z: cellMid(gz), yaw: (rot * Math.PI) / 2 }
  }

  boxes(p, parts = PARTS[p.type]) {
    const c = Math.round(Math.cos(p.yaw))
    const s = Math.round(Math.sin(p.yaw))
    return parts.map(([x0, y0, z0, x1, y1, z1]) => {
      const ax = x0 * c + z0 * s
      const bx = x1 * c + z1 * s
      const az = -x0 * s + z0 * c
      const bz = -x1 * s + z1 * c
      return { x0: p.x + Math.min(ax, bx), x1: p.x + Math.max(ax, bx), y0: p.y + y0, y1: p.y + y1, z0: p.z + Math.min(az, bz), z1: p.z + Math.max(az, bz), owner: { piece: p } }
    })
  }

  insert(p) {
    p.key = keyOf(slotOf(p.type), p.gx, p.gz, p.level, p.side)
    this.pieces.set(p.key, p)
    this.place(p)
    p.light = this.g.world.lightAt(p.x, p.y + 1, p.z, v).clone()
    if (p.type === 'generator') {
      p.on ??= true
      p.hp ??= 100
      this.generator = p
    }
    if (p.type === 'turret') Object.assign(p, { aim: p.yaw, cool: 0, scan: 0 })
    if (p.type === 'emp' || p.type === 'steamtrap') p.cool = 0
    this.link(p)
    if (p.type === 'floor') {
      const top = this.get('cell', p.gx, p.gz, p.level)
      if (top) {
        this.unlink(top)
        this.place(top)
        this.link(top)
      }
    }
    this.dirty = true
  }

  link(p) {
    const { world } = this.g
    p.boxes = this.boxes(p)
    if (p.type === 'door' && !p.open) p.boxes.push(...this.boxes(p, [LEAF]))
    p.boxes.forEach((b) => world.addBox(b))
    if (EDGE_TYPES.has(p.type)) this.refreshEdge(p)
    else if (p.level === 0 && SOLID_CELL.has(p.type)) world.setBlocked(p.gx, p.gz, true)
  }

  unlink(p) {
    const { world } = this.g
    p.boxes?.forEach((b) => world.removeBox(b))
    if (EDGE_TYPES.has(p.type)) world.setEdge(p.gx, p.gz, p.side, null)
    else if (p.level === 0 && SOLID_CELL.has(p.type)) world.setBlocked(p.gx, p.gz, false)
  }

  refreshEdge({ gx, gz, side }) {
    const low = this.get('edge', gx, gz, 0, side)
    const high = this.get('edge', gx, gz, 1, side)
    const shut = (p) => !!p && p.type !== 'fence' && !(p.type === 'door' && p.open)
    this.g.world.setEdge(gx, gz, side, low || high ? { ground: shut(low), fly: shut(high), cost: low?.type === 'fence' ? 4 : 1 } : null)
  }

  // where the held piece would go for the current view
  target(type, eye, dir) {
    const ray = this.g.world.raycast(eye, dir, 6)
    const t = Math.min(ray.t, 5) - 0.02
    const px = eye.x + dir.x * t
    const py = Math.max(0, eye.y + dir.y * t)
    const pz = eye.z + dir.z * t
    const gx = toCell(px)
    const gz = toCell(pz)
    const lift = EDGE_TYPES.has(type) ? 0.6 : type === 'floor' ? 0.9 : 0.4
    const p = { type, gx, gz, side: 0, level: Math.min(MAX_LEVEL - 1, Math.floor((py + lift) / LEVEL_H)), rot: this.rot }
    if (EDGE_TYPES.has(type)) {
      const fx = px - gx * CELL
      const fz = pz - gz * CELL
      const near = Math.min(fx, CELL - fx, fz, CELL - fz)
      if (near === fx) p.side = EDGE_WEST
      else if (near === CELL - fx) {
        p.side = EDGE_WEST
        p.gx++
      } else {
        p.side = EDGE_NORTH
        if (near !== fz) p.gz++
      }
      p.rot = 0
    }
    return p
  }

  problem(p) {
    const { world, player, loot } = this.g
    if (!inBuildZone(p.gx, p.gz)) return 'Hanya bisa membangun di Sektor Fondasi'
    const slot = slotOf(p.type)
    if (this.get(slot, p.gx, p.gz, p.level, p.side)) return 'Sudah terisi'
    if (p.type === 'generator' && this.generator) return 'Generator Utama hanya satu'
    const neighbours = p.side === EDGE_WEST ? [[p.gx, p.gz], [p.gx - 1, p.gz]] : [[p.gx, p.gz], [p.gx, p.gz - 1]]
    if (slot === 'edge') {
      if (neighbours.every(([x, z]) => world.height(x, z) > 0)) return 'Terhalang'
      if (p.level && !this.get('edge', p.gx, p.gz, p.level - 1, p.side) && !neighbours.some(([x, z]) => this.get('floor', x, z, p.level))) return 'Butuh tumpuan'
    } else {
      if (world.height(p.gx, p.gz) > p.level * LEVEL_H) return 'Terhalang'
      if (slot === 'floor' && p.level) {
        if (this.get('cell', p.gx, p.gz, p.level - 1)?.type === 'stairs') return 'Lubang tangga'
        const held = [[p.gx, p.gz, 0], [p.gx, p.gz, 1], [p.gx + 1, p.gz, 0], [p.gx, p.gz + 1, 1]].some(([x, z, s]) => this.get('edge', x, z, p.level - 1, s) && this.get('edge', x, z, p.level - 1, s).type !== 'fence')
        const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => this.get('floor', p.gx + x, p.gz + z, p.level) || this.get('cell', p.gx + x, p.gz + z, p.level - 1)?.type === 'stairs')
        if (!held && !beside) return 'Butuh tumpuan'
      }
      if (slot === 'cell') {
        if (p.level && !this.get('floor', p.gx, p.gz, p.level)) return 'Butuh lantai'
        if (p.type === 'stairs' && this.get('floor', p.gx, p.gz, p.level + 1)) return 'Tertutup lantai atas'
      }
    }
    this.place(p)
    const body = player.body
    const list = this.boxes(p, p.type === 'door' ? [...PARTS.door, LEAF] : undefined)
    if (p.type !== 'floor' && !bodyFits(body.position, body.radius, body.height, list)) return 'Kamu menghalangi'
    if (p.level === 0) {
      for (const o of loot.active.values()) {
        if (o.box && list.some((b) => b.y1 > 0.3 && b.x1 > o.box.x0 && b.x0 < o.box.x1 && b.z1 > o.box.z0 && b.z0 < o.box.z1)) return 'Bongkar rongsokan di sini dulu'
      }
    }
    return null
  }

  preview(type, eye, dir) {
    for (const [name, mesh] of Object.entries(this.ghosts)) mesh.visible = name === type
    if (!type) return (this.plan = null)
    const p = this.target(type, eye, dir)
    p.problem = this.problem(p)
    this.place(p)
    const mesh = this.ghosts[type]
    mesh.position.set(p.x, p.y, p.z)
    mesh.rotation.y = p.yaw
    mesh.updateMatrixWorld()
    this.ghostMaterial.color.set(p.problem ? 0xff3a2a : 0x4affa0)
    return (this.plan = p)
  }

  confirm() {
    const p = this.plan
    if (!p) return false
    if (p.problem) {
      this.g.toast(p.problem, 'bad')
      this.g.audio.ui('bad')
      return false
    }
    const { type, gx, gz, level, side, rot } = p
    this.insert({ type, gx, gz, level, side, rot })
    this.g.audio.ui('place')
    this.g.audio.clang({ x: p.x, y: p.y + 1, z: p.z }, 0.2)
    this.g.noise(p.x, p.z, 12)
    return true
  }

  remove(p) {
    this.unlink(p)
    this.pieces.delete(p.key)
    if (EDGE_TYPES.has(p.type)) this.refreshEdge(p)
    if (p === this.generator) this.generator = null
    if (p.type === 'floor') {
      const top = this.get('cell', p.gx, p.gz, p.level)
      if (top) {
        this.unlink(top)
        this.place(top)
        this.link(top)
      }
    }
    this.dirty = true
    this.g.inventory.add(p.type, 1)
    this.g.toast(`${ITEMS[p.type].name} dibongkar`, 'good')
  }

  toggleDoor(p) {
    this.unlink(p)
    p.open = !p.open
    this.link(p)
    this.dirty = true
    this.g.audio.clang({ x: p.x, y: 1, z: p.z }, 0.12)
  }

  get powered() {
    return !!this.generator?.on && this.generator.hp > 0
  }

  safeAt(x, z) {
    return this.powered && Math.hypot(x - this.generator.x, z - this.generator.z) < SAFE_RADIUS
  }

  damageGenerator(amount) {
    const gen = this.generator
    if (!gen || gen.hp <= 0) return
    gen.hp = Math.max(0, gen.hp - amount)
    if (gen.hp > 0) return
    gen.on = false
    this.g.toast('GENERATOR LUMPUH! Perbaiki dengan 3 Scrap Metal + 1 Copper Wire', 'bad')
    this.g.audio.emp({ x: gen.x, y: 1, z: gen.z })
    this.g.fx.explosion(gen.x, 1.2, gen.z, 0.5)
  }

  repair() {
    if (!this.g.inventory.spend({ scrap: 3, copper: 1 })) return this.g.toast('Butuh 3 Scrap Metal + 1 Copper Wire', 'bad')
    this.generator.hp = 100
    this.generator.on = true
    this.g.audio.ui('craft')
    this.g.toast('Generator menyala lagi', 'good')
  }

  benchNear(p) {
    for (const o of this.pieces.values()) if (o.type === 'workbench' && Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) < 4.6) return true
    return false
  }

  lights(out) {
    const gen = this.generator
    if (this.powered) out.push({ x: gen.x, y: gen.y + 4.4, z: gen.z, c: [1.25, 0.88, 0.5], radius: 22 })
    return out
  }

  updateTurret(t, dt) {
    const { robots, fx, audio } = this.g
    t.cool -= dt
    t.scan -= dt
    v.set(t.x, t.y + 1.35, t.z)
    if (t.scan <= 0) {
      t.scan = 0.25
      t.target = null
      let best = TURRET.range
      for (const e of robots.list) {
        const dx = e.pos.x - t.x
        const dz = e.pos.z - t.z
        const d = Math.hypot(dx, dz)
        // far out only the half circle in front of the mount, up close all around
        if (d > best || (d > TURRET.close && dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw) < 0)) continue
        // a robot pushed right up against the turret sits inside its own collider
        if (d > 1 && !this.g.world.sees(muzzle.set(t.x + (dx / d) * 0.6, t.y + 1.45, t.z + (dz / d) * 0.6), e.center)) continue
        best = d
        t.target = e
      }
    }
    const e = t.target?.hp > 0 ? t.target : null
    const want = e ? Math.atan2(e.pos.x - t.x, e.pos.z - t.z) : t.yaw + Math.sin(this.g.time * 0.7 + t.gx) * 0.8
    const diff = Math.atan2(Math.sin(want - t.aim), Math.cos(want - t.aim))
    t.aim += Math.max(-TURRET.turn * dt, Math.min(TURRET.turn * dt, diff))
    t.pitch = e ? -Math.atan2(e.center.y - v.y, Math.hypot(e.pos.x - t.x, e.pos.z - t.z)) : 0
    if (!e || Math.abs(diff) > 0.15 || t.cool > 0) return
    t.cool = TURRET.delay
    muzzle.set(t.x + Math.sin(t.aim) * 0.9, t.y + 1.45, t.z + Math.cos(t.aim) * 0.9)
    fx.beam(muzzle, e.center, [2.4, 1.6, 0.5], 0.035, 0.07)
    fx.flash(muzzle.x, muzzle.y, muzzle.z, [2, 1.2, 0.4], 6, 0.07)
    audio.shot('turret', muzzle)
    e.hit(TURRET.damage, { factor: 0.8, from: v })
  }

  updateTrap(t, dt) {
    const { robots, fx, audio } = this.g
    t.cool -= dt
    if (t.type === 'emp') {
      if (t.cool > 0 || !robots.list.some((e) => e.type === 'drone' && !e.stun && Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 6)) return
      t.cool = 20
      for (const e of robots.list) if (e.type === 'drone' && Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 12) e.stun = 6
      fx.burst(fx.hot, t.x, t.y + 0.7, t.z, 40, { color: [0.4, 1.2, 4], speed: 12, life: 0.6, size: 0.18, gravity: 0, drag: 2, up: 0 })
      fx.flash(t.x, t.y + 1.5, t.z, [1, 3, 8], 16, 0.7)
      audio.emp({ x: t.x, y: 1, z: t.z })
      return
    }
    if (t.cool <= 0 && robots.list.some((e) => e.type === 'sweeper' && Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 1.9)) {
      t.cool = 7
      audio.steam({ x: t.x, y: 0.5, z: t.z })
    }
    if (t.cool > 5) {
      fx.steam(t.x + Math.random() - 0.5, t.y + 0.1, t.z + Math.random() - 0.5, 0.8)
      for (const e of robots.list) if (e.type === 'sweeper' && Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 2.2) e.hit(38 * dt, { factor: 1, silent: true })
    }
  }

  update(dt) {
    let head = false
    for (const p of this.pieces.values()) {
      if (p.type === 'turret') {
        this.updateTurret(p, dt)
        head = true
      } else if (p.type === 'emp' || p.type === 'steamtrap') this.updateTrap(p, dt)
    }
    if (head || this.dirty) {
      const pool = this.pools.turrethead
      pool.begin()
      for (const p of this.pieces.values()) if (p.type === 'turret') pool.add(p.x, p.y + 1.25, p.z, p.aim, p.light, p.pitch ?? 0)
      pool.end()
    }
    if (!this.dirty) return
    this.dirty = false
    for (const [name, pool] of Object.entries(this.pools)) if (name !== 'turrethead') pool.begin()
    for (const p of this.pieces.values()) {
      this.pools[MODEL[p.type] ?? p.type].add(p.x, p.y, p.z, p.yaw, p.light)
      if (p.type !== 'door') continue
      if (!p.open) this.pools.doorleaf.add(p.x, p.y, p.z, p.yaw, p.light)
      else this.pools.doorleaf.add(p.x - Math.cos(p.yaw) * 0.75 + Math.sin(p.yaw) * 0.75, p.y, p.z + Math.sin(p.yaw) * 0.75 + Math.cos(p.yaw) * 0.75, p.yaw + Math.PI / 2, p.light)
    }
    for (const [name, pool] of Object.entries(this.pools)) if (name !== 'turrethead') pool.end()
  }
}
