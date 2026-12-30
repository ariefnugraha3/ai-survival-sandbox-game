import * as THREE from 'three'
import { InstancePool } from '../procedural/InstancePool.js'
import { createBeamMaterial, createShadowMaterial } from '../procedural/materials.js'
import { robotModels } from '../procedural/models.js'
import { isHome, toCell, toChunk } from '../world/grid.js'
import { SecurityDrone } from './SecurityDrone.js'
import { SweeperBot } from './SweeperBot.js'

const KIND = { drone: SecurityDrone, sweeper: SweeperBot }
const DESPAWN = 105
const POPULATION = [{ drone: 0, sweeper: 0 }, { drone: 3, sweeper: 3 }, { drone: 6, sweeper: 2 }, { drone: 4, sweeper: 2 }]
const coneTint = new THREE.Vector3()
const lit = new THREE.Vector3()

export class RobotManager {
  constructor(g) {
    this.g = g
    this.list = []
    this.budget = 0
    this.spawnIn = 2
    this.lure = 50
    const { scene, world } = g
    const { simple } = g.quality
    this.drones = new InstancePool(scene, robotModels.drone(simple), world.propMaterial, 48, true, 200)
    this.sweepers = new InstancePool(scene, robotModels.sweeper(simple), world.propMaterial, 48, true, 200)
    this.brushes = new InstancePool(scene, robotModels.brush(simple), world.propMaterial, 48)
    const cone = new THREE.CylinderGeometry(0.08, 2, 7, 12, 1, true)
    cone.translate(0, -3.5, 0)
    cone.rotateX(-Math.PI / 2)
    this.cones = new InstancePool(scene, cone, createBeamMaterial(true), 48, true, 200)
    this.cones.mesh.renderOrder = 4
    const disc = new THREE.PlaneGeometry(1, 1)
    disc.rotateX(-Math.PI / 2)
    this.shadows = new InstancePool(scene, disc, createShadowMaterial(), 96, false, 70)
    this.shadows.mesh.renderOrder = 2
  }

  clear() {
    this.list.length = 0
  }

  spawn(type, x, z, raid = false) {
    if (this.list.length >= 46) return null
    const e = new KIND[type](this.g, x, z)
    if (raid) {
      e.raid = true
      e.state = 'raid'
    }
    this.list.push(e)
    return e
  }

  get raiders() {
    return this.list.reduce((n, e) => n + (e.raid ? 1 : 0), 0)
  }

  kill(e) {
    const { fx, audio, loot, stats } = this.g
    fx.explosion(e.center.x, e.center.y, e.center.z, e.type === 'drone' ? 0.5 : 0.8)
    audio.explosion(e.center)
    loot.dropCarcass(e.pos.x, e.pos.z, e.type)
    stats.kills++
    this.g.bus.emit('robot_killed', e.type)
  }

  noise(x, z, radius, loud) {
    for (const e of this.list) {
      const d = Math.hypot(e.pos.x - x, e.pos.z - z)
      if (d < radius) e.hear(x, z, loud && d < radius * 0.45)
    }
  }

  populate(dt) {
    const { player, world, build, cycle } = this.g
    const p = player.body.position
    this.spawnIn -= dt
    if (this.spawnIn > 0 || player.dead) return
    this.spawnIn = 1.2
    this.list = this.list.filter((e) => e.raid || Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < DESPAWN)
    const want = POPULATION[world.district(p.x, p.z)]
    for (const type of ['drone', 'sweeper']) {
      const have = this.list.reduce((n, e) => n + (!e.raid && e.type === type ? 1 : 0), 0)
      if (have >= want[type] + Math.min(3, cycle.wave >> 1)) continue
      if (!want[type]) continue
      const a = Math.random() * 6.283
      const r = 42 + Math.random() * 34
      const at = world.freeNear(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 5)
      if (isHome(toChunk(at.x), toChunk(at.z)) || Math.hypot(at.x - p.x, at.z - p.z) < 34) continue
      const cell = [toCell(at.x), toCell(at.z)]
      if (world.roofed(...cell) || !world.open(...cell, type === 'drone')) continue
      this.spawn(type, at.x, at.z)
      return
    }
    // a running generator can be heard outside and draws single scouts
    if (!build.powered || cycle.phase === 'wave') return
    this.lure -= 1.2
    if (this.lure > 0) return
    this.lure = 70 + Math.random() * 60
    const gate = cycle.gate()
    const scout = this.spawn('drone', gate.x, gate.z)
    if (scout) scout.hear(build.generator.x, build.generator.z, false)
  }

  // shot test against robots, returns the closest one in front of max
  trace(o, d, max, pad = 0) {
    let best = null
    let t = max
    for (const e of this.list) {
      const dx = e.center.x - o.x
      const dy = e.center.y - o.y
      const dz = e.center.z - o.z
      const along = dx * d.x + dy * d.y + dz * d.z
      if (along < 0 || along > t + 1) continue
      const r = e.radius + pad
      const off = dx * dx + dy * dy + dz * dz - along * along
      if (off > r * r) continue
      const at = along - Math.sqrt(r * r - off)
      if (at < t) {
        t = Math.max(0, at)
        best = e
      }
    }
    return best && { robot: best, t }
  }

  separate() {
    for (let i = 0; i < this.list.length; i++) {
      for (let j = i + 1; j < this.list.length; j++) {
        const a = this.list[i]
        const b = this.list[j]
        if (a.type !== b.type) continue
        const dx = b.pos.x - a.pos.x
        const dz = b.pos.z - a.pos.z
        const d = Math.hypot(dx, dz)
        if (d > 1.7 || d < 0.001) continue
        const k = ((1.7 - d) / d) * 0.06
        a.slide(-dx * k, -dz * k)
        b.slide(dx * k, dz * k)
      }
    }
  }

  nearest(n) {
    const p = this.g.player.eye
    const away = (e) => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    return [...this.list].sort((a, b) => away(a) - away(b)).slice(0, n)
  }

  update(dt) {
    this.budget = 1
    this.populate(dt)
    for (const e of [...this.list]) e.tick(dt)
    this.separate()
    this.list = this.list.filter((e) => e.hp > 0)
    this.draw()
  }

  draw() {
    const pools = [this.drones, this.sweepers, this.brushes, this.cones, this.shadows]
    for (const p of pools) p.begin()
    const { time, build, world } = this.g
    for (const e of this.list) {
      const tint = lit.copy(e.light).addScalar(e.hurt * 1.2)
      const { x, y, z } = e.pos
      if (e.type === 'drone') {
        const dead = e.stun > 0
        this.drones.add(x, y, z, e.yaw, tint, dead ? 0.5 : 0.12 + Math.sin(time * 1.7 + e.phase) * 0.05, dead ? 0.4 : Math.sin(time * 1.3 + e.phase) * 0.08)
        if (!dead) {
          const hot = e.state === 'chase'
          this.cones.add(x, y - 0.05, z, e.yaw, hot ? coneTint.set(0.26, 0.025, 0.015) : e.state === 'search' || e.raid ? coneTint.set(0.17, 0.08, 0.015) : coneTint.set(0.045, 0.06, 0.07), 0.42)
        }
        this.shadows.add(x, (build.floorAt(x, z) || world.groundAt(x, z)) + 0.03, z, 0, null, 0, 0, 1.7)
      } else {
        e.lift += ((build.floorAt(x, z) || world.groundAt(x, z)) - e.lift) * 0.2
        const { lift } = e
        this.sweepers.add(x, y + lift, z, e.yaw, tint)
        this.brushes.add(x + Math.sin(e.yaw) * 0.95, y + 0.42 + lift, z + Math.cos(e.yaw) * 0.95, e.yaw, tint, e.spin)
        this.shadows.add(x, lift + 0.03, z, e.yaw, null, 0, 0, 2.9)
      }
    }
    for (const p of pools) p.end()
  }
}
