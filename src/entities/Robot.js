import * as THREE from 'three'
import { findPath } from '../world/Pathfinder.js'
import { SIZE, toCell } from '../world/grid.js'

// stopping distance in front of a turret, clears its cell even on the diagonal
const BESIDE = 2.2

const turnTo = (from, to, max) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + Math.max(-max, Math.min(max, d))
}

export class Robot {
  constructor(g, x, z) {
    this.g = g
    this.pos = new THREE.Vector3(x, 0, z)
    this.center = new THREE.Vector3(x, 1, z)
    this.light = new THREE.Vector3()
    this.yaw = Math.random() * 6.28
    this.state = 'patrol'
    this.alert = 0
    this.stun = 0
    this.think = Math.random() * 0.3
    this.lightAge = 0
    this.repath = 0
    this.path = []
    this.complete = true
    this.goal = { x, z }
    this.home = { x, z }
    this.lost = 0
    this.hurt = 0
    this.lift = 0
  }

  get fly() {
    return false
  }

  // a fixed loop of lane points around the spawn, walked over and over
  planRoute() {
    const { world } = this.g
    this.route = []
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + this.yaw
      this.route.push(world.freeNear(this.home.x + Math.cos(a) * 26, this.home.z + Math.sin(a) * 26, 6))
    }
    this.leg = 0
  }

  // follows a cached path; the manager hands out only a few searches per frame
  travel(dt, x, z, speed) {
    const { world, robots } = this.g
    this.repath -= dt
    const moved = Math.hypot(x - this.goal.x, z - this.goal.z)
    if ((this.repath <= 0 || moved > 5) && robots.budget > 0) {
      robots.budget--
      this.goal = { x, z }
      const found = findPath(world, this.pos.x, this.pos.z, x, z, this.fly, this.state === 'patrol' ? 700 : 1600)
      this.path = found.points
      this.complete = found.complete
      this.repath = 1.6 + Math.random() * 1.2
    }
    const next = this.path[0]
    if (!next) return true
    const dx = next.x - this.pos.x
    const dz = next.z - this.pos.z
    const d = Math.hypot(dx, dz)
    if (d < 0.35) {
      this.path.shift()
      return this.path.length === 0
    }
    this.face(Math.atan2(dx, dz), dt)
    const step = Math.min(d, speed * dt)
    this.pos.x += (dx / d) * step
    this.pos.z += (dz / d) * step
    return false
  }

  // free movement that still respects walls
  slide(mx, mz) {
    const { world } = this.g
    const cx = toCell(this.pos.x)
    const cz = toCell(this.pos.z)
    const nx = toCell(this.pos.x + mx + Math.sign(mx) * 0.6)
    if (nx === cx || world.stepCost(cx, cz, nx, cz, this.fly)) this.pos.x += mx
    const nz = toCell(this.pos.z + mz + Math.sign(mz) * 0.6)
    const x = toCell(this.pos.x)
    if (nz === cz || world.stepCost(x, cz, x, nz, this.fly)) this.pos.z += mz
  }

  face(yaw, dt, rate = 4) {
    this.yaw = turnTo(this.yaw, yaw, rate * dt)
  }

  // sight grows with the torch, hearing is handled by hear()
  look(dt) {
    const { player, world, state } = this.g
    const p = player.eye
    const dx = p.x - this.pos.x
    const dz = p.z - this.pos.z
    const d = Math.hypot(dx, dz)
    this.distance = d
    this.think -= dt
    if (this.think > 0) return
    this.think = 0.18
    const ahead = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / (d || 1)
    let range = ahead > 0.25 ? this.sight : this.sight * 0.35
    if (state.flashlightOn) range = Math.max(range, this.sight * (ahead > -0.2 ? 2 : 1.1))
    if (this.state === 'chase') range = this.sight * 2.4
    this.visible = !player.dead && d < range && world.sees(this.center, p)
    if (this.visible) {
      this.lost = 0
      this.seen = { x: p.x, z: p.z }
      this.alert += this.state === 'chase' ? 1 : 0.18 * (d < 7 ? 5 : state.flashlightOn ? 2.4 : 1.5)
      if (this.alert >= 1 && this.state !== 'chase') this.engage()
    } else {
      this.alert = Math.max(0, this.alert - 0.04)
      this.lost += 0.18
    }
  }

  engage() {
    this.state = 'chase'
    this.alert = 1
    this.lost = 0
    this.repath = 0
    this.g.audio.alert(this.center)
  }

  hear(x, z, near) {
    if (this.state === 'chase' || this.stun > 0) return
    if (this.raid && !near) return
    this.seen = { x, z }
    // stop beside a turret that gave itself away, inside its cell every line of fire is blocked
    if (!this.fly && this.g.world.blocked.has(toCell(z) * SIZE + toCell(x))) {
      const d = Math.hypot(this.pos.x - x, this.pos.z - z)
      const k = Math.min(1, BESIDE / (d || 1))
      this.seen = { x: x + (this.pos.x - x) * k, z: z + (this.pos.z - z) * k }
    }
    if (near) return this.engage()
    this.state = 'search'
    this.searchTime = 14
    this.repath = 0
  }

  tick(dt) {
    this.hurt = Math.max(0, this.hurt - dt * 4)
    this.lightAge -= dt
    if (this.lightAge <= 0) {
      this.lightAge = 0.35 + Math.random() * 0.2
      this.g.world.lightAt(this.pos.x, 2, this.pos.z, this.light)
      if (this.g.build.safeAt(this.pos.x, this.pos.z)) this.light.addScalar(0.1)
    }
    if (this.stun > 0) {
      this.stun = Math.max(0, this.stun - dt)
      if (Math.random() < dt * 9) this.g.fx.sparks(this.center.x, this.center.y, this.center.z, 2, [0.5, 1.4, 4])
      this.disabled(dt)
      return
    }
    this.look(dt)
    this.act(dt)
  }

  disabled() {}

  wander(dt, speed) {
    if (!this.route) this.planRoute()
    const to = this.route[this.leg]
    if (this.travel(dt, to.x, to.z, speed) && Math.hypot(to.x - this.pos.x, to.z - this.pos.z) < 5) this.leg = (this.leg + 1) % this.route.length
    else if (!this.path.length && this.repath < 0.5) this.leg = (this.leg + 1) % this.route.length
  }

  search(dt, speed) {
    this.searchTime -= dt
    const there = this.travel(dt, this.seen.x, this.seen.z, speed)
    if (there) this.yaw += Math.sin(this.g.time * 1.5) * dt * 2
    if (this.searchTime <= 0) this.state = this.raid ? 'raid' : 'patrol'
  }

  hit(amount, { factor = 1, from = null, silent = false } = {}) {
    if (this.hp <= 0) return 0
    const dealt = amount * factor
    this.hp -= dealt
    this.hurt = 1
    if (!silent && from && this.state !== 'chase') this.hear(from.x, from.z, Math.hypot(from.x - this.pos.x, from.z - this.pos.z) < 30)
    if (this.hp <= 0) this.g.robots.kill(this)
    return dealt
  }
}
