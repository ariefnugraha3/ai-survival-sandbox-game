import { Robot } from './Robot.js'

const PULSE_RANGE = 16

export class SweeperBot extends Robot {
  constructor(g, x, z) {
    super(g, x, z)
    this.type = 'sweeper'
    this.hp = this.maxHp = 190
    this.sight = 11
    this.radius = 0.95
    this.cool = 1
    this.spin = 0
  }

  disabled() {
    this.center.set(this.pos.x, 0.95, this.pos.z)
  }

  // thin attacks bounce off everywhere except the cooling vent on its back
  hit(amount, options = {}) {
    const { from, light } = options
    if (!from) return super.hit(amount, options)
    const [dx, dz] = [from.x - this.pos.x, from.z - this.pos.z]
    const behind = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / (Math.hypot(dx, dz) || 1) < -0.5
    const factor = behind ? 1.6 : light ? 0.12 : options.factor ?? 0.75
    this.g.fx.sparks(this.center.x, this.center.y, this.center.z, behind ? 12 : 4, behind ? [0.6, 2, 4] : undefined)
    super.hit(amount, { ...options, factor })
    return light && !behind ? -1 : amount * factor
  }

  act(dt) {
    this.center.set(this.pos.x, 0.95, this.pos.z)
    this.cool -= dt
    this.spin += dt * (this.state === 'chase' ? 14 : 5)
    const { player, build } = this.g
    const speed = this.crossingFence() ? 0.4 : 1

    if (this.state === 'chase') {
      const p = player.body.position
      if (this.lost > 9) {
        this.state = 'search'
        this.searchTime = 10
      } else if (this.distance < 2 && Math.abs(p.y - this.pos.y) < 1.8) {
        this.face(Math.atan2(p.x - this.pos.x, p.z - this.pos.z), dt, 5)
        if (this.cool <= 0 && this.visible) {
          this.cool = 1.1
          const d = this.distance || 1
          player.damage(20, 'sikat bot pembersih')
          player.body.velocity.x += ((p.x - this.pos.x) / d) * 6
          player.body.velocity.z += ((p.z - this.pos.z) / d) * 6
          this.g.audio.clang(this.center, 0.35)
        }
      } else {
        const to = this.visible ? p : this.seen
        const stuck = this.travel(dt, to.x, to.z, 2.7 * speed) && !this.complete
        if (stuck && this.raid) this.state = 'raid'
        else if (stuck) this.press(dt)
      }
      return
    }
    if (this.state === 'search') return this.search(dt, 1.9 * speed)
    if (!this.raid) return this.wander(dt, 1.2 * speed)

    const gen = build.generator
    if (!gen || gen.hp <= 0) return void this.travel(dt, player.body.position.x, player.body.position.z, 2 * speed)
    const d = Math.hypot(gen.x - this.pos.x, gen.z - this.pos.z)
    if (d < 3.4) {
      this.face(Math.atan2(gen.x - this.pos.x, gen.z - this.pos.z), dt)
      if (this.cool <= 0) {
        this.cool = 0.8
        build.damageGenerator(5)
        this.g.fx.sparks(gen.x, gen.y + 0.8, gen.z, 12)
        this.g.audio.clang(this.center, 0.3)
      }
    } else if (this.travel(dt, gen.x, gen.z, 2.1 * speed)) this.press(dt)
  }

  crossingFence() {
    const list = this.g.build.pieces.size ? this.g.world.query(this.pos.x, this.pos.z, 0.6) : []
    return list.some((b) => b.owner?.piece?.type === 'fence' && Math.abs((b.x0 + b.x1) / 2 - this.pos.x) < (b.x1 - b.x0) / 2 + 0.9 && Math.abs((b.z0 + b.z1) / 2 - this.pos.z) < (b.z1 - b.z0) / 2 + 0.9)
  }

  // walls cannot be broken, so a sealed base is worn down with pulses against the generator
  press() {
    if (this.cool > 0) return
    this.cool = 3
    const { build, fx, audio } = this.g
    const gen = build.generator
    fx.burst(fx.hot, this.center.x, this.center.y, this.center.z, 18, { color: [3, 1.2, 0.2], speed: 8, life: 0.4, size: 0.14, gravity: 0, drag: 2, up: 0 })
    fx.flash(this.center.x, 1.4, this.center.z, [3, 1.2, 0.3], 9, 0.35)
    audio.tone(this.center, { gain: 0.5, time: 0.5, type: 'sawtooth', from: 90, to: 40 })
    if (gen && Math.hypot(gen.x - this.pos.x, gen.z - this.pos.z) < PULSE_RANGE) build.damageGenerator(4)
  }
}
