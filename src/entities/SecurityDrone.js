import * as THREE from 'three'
import { FLY_HEIGHT } from '../world/World.js'
import { Robot } from './Robot.js'

const CHARGE = 0.55
const LOCK = 0.17
const DAMAGE = 9
const aim = new THREE.Vector3()
const eye = new THREE.Vector3()

export class SecurityDrone extends Robot {
  constructor(g, x, z) {
    super(g, x, z)
    this.type = 'drone'
    this.hp = this.maxHp = 46
    this.sight = 14
    this.radius = 0.75
    this.altitude = FLY_HEIGHT
    this.pos.y = FLY_HEIGHT
    this.phase = Math.random() * 6
    this.cool = 1 + Math.random()
    this.side = Math.random() < 0.5 ? 1 : -1
    this.tilt = 0
    this.target = new THREE.Vector3()
  }

  get fly() {
    return true
  }

  disabled(dt) {
    this.charge = 0
    this.pos.y = Math.max(0.4, this.pos.y - dt * 5)
    this.center.copy(this.pos)
  }

  act(dt) {
    const { g } = this
    const near = this.visible && this.distance < 12
    const low = near && !g.build.pieces.size ? 2.6 : this.altitude
    this.pos.y += (low + Math.sin(g.time * 2 + this.phase) * 0.16 - this.pos.y) * Math.min(1, dt * 2.4)
    this.center.copy(this.pos)
    this.cool -= dt

    if (this.state === 'chase') this.chase(dt)
    else if (this.state === 'search') this.search(dt, 4.4)
    else if (this.raid) this.assault(dt)
    else this.wander(dt, 2.6)
    this.shoot(dt)
  }

  chase(dt) {
    if (this.lost > 7) {
      this.state = 'search'
      this.searchTime = 10
      return
    }
    const p = this.g.player.eye
    const [dx, dz] = [p.x - this.pos.x, p.z - this.pos.z]
    const d = Math.hypot(dx, dz) || 1
    if (!this.visible) return void this.travel(dt, this.seen.x, this.seen.z, 5.4)
    this.path.length = 0
    this.face(Math.atan2(dx, dz), dt, 6)
    const push = d > 10 ? 1 : d < 6 ? -0.9 : 0
    if (Math.random() < dt * 0.4) this.side *= -1
    const speed = this.charge ? 1 : 4.2
    this.slide(((dx / d) * push - (dz / d) * this.side * 0.6) * speed * dt, ((dz / d) * push + (dx / d) * this.side * 0.6) * speed * dt)
    if (this.cool <= 0 && !this.charge && d < 24) this.begin(null)
  }

  assault(dt) {
    const gen = this.g.build.generator
    if (!gen || gen.hp <= 0) {
      const p = this.g.player.body.position
      return void this.travel(dt, p.x, p.z, 4)
    }
    const d = Math.hypot(gen.x - this.pos.x, gen.z - this.pos.z)
    if (d > 9) return void this.travel(dt, gen.x, gen.z, 4.2)
    this.face(Math.atan2(gen.x - this.pos.x, gen.z - this.pos.z), dt, 5)
    this.slide(-((gen.z - this.pos.z) / d) * this.side * 2 * dt, ((gen.x - this.pos.x) / d) * this.side * 2 * dt)
    if (this.cool > 0 || this.charge) return
    aim.set(gen.x, gen.y + 1.5, gen.z)
    this.g.world.sees(this.center, aim) ? this.begin(gen) : (this.cool = 0.7)
  }

  begin(gen) {
    this.charge = CHARGE
    this.victim = gen
    this.g.audio.charge(this.center)
  }

  shoot(dt) {
    if (!this.charge) return
    const { g } = this
    this.charge -= dt
    // the aim freezes just before the shot, so moving sideways dodges it
    if (this.charge > LOCK) this.victim ? this.target.set(this.victim.x, this.victim.y + 1.2, this.victim.z) : this.target.copy(g.player.eye).setY(g.player.eye.y - 0.45)
    if (this.charge > 0) {
      if (Math.random() < dt * 40) g.fx.beam(this.center, this.target, [0.5, 0.05, 0.04], 0.012, 0.05)
      return
    }
    this.charge = 0
    this.cool = 1.5 + Math.random() * 0.8
    const dir = aim.subVectors(this.target, this.center).normalize()
    eye.copy(this.center).addScaledVector(dir, 0.6)
    const ray = g.world.raycast(eye, dir, 34)
    const end = this.target.clone().copy(eye).addScaledVector(dir, ray.t)
    g.fx.beam(eye, end, [3.4, 0.5, 0.4], 0.06, 0.16)
    g.fx.flash(end.x, end.y, end.z, [2.5, 0.4, 0.3], 7, 0.18)
    g.fx.sparks(end.x, end.y, end.z, 6, [3, 0.6, 0.4])
    g.audio.laser(this.center)
    if (this.victim) {
      if (ray.owner?.piece === this.victim) g.build.damageGenerator(4)
      return
    }
    const p = g.player.eye
    const along = (p.x - eye.x) * dir.x + (p.y - 0.5 - eye.y) * dir.y + (p.z - eye.z) * dir.z
    if (along < 0 || along > ray.t + 0.8) return
    const miss = Math.hypot(p.x - eye.x - dir.x * along, p.y - 0.5 - eye.y - dir.y * along, p.z - eye.z - dir.z * along)
    if (miss < 0.75) {
      g.player.damage(DAMAGE, 'laser drone')
      g.player.slow = 0.7
    }
  }
}
