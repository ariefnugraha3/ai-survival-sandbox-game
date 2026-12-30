import * as THREE from 'three'
import { shared } from '../procedural/materials.js'
import { moveBody } from '../world/collision.js'

const EYE_HEIGHT = 1.7
const WALK_SPEED = 4.2
const SPRINT_SPEED = 6.8
const JUMP_SPEED = 5.6
const GRAVITY = 16
const GROUND_ACCEL = 12
const AIR_ACCEL = 3
const STEP_HEIGHT = 0.55
const LOOK = 0.0021

const DRAIN = { hunger: 100 / 1300, thirst: 100 / 950, flashlight: 0.3, mask: 1.5, choke: 7, starve: 0.8 }
const GAIN = { rest: 1.6, charge: 6, air: 1.2 }

export class PlayerFPV {
  constructor(g) {
    this.g = g
    this.eye = new THREE.Vector3()
    this.dir = new THREE.Vector3(0, 0, -1)
    this.body = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), radius: 0.35, height: 1.8, grounded: true }
    this.reset(0, 0, 0)
  }

  reset(x, z, yaw, y = 0) {
    this.body.position.set(x, y, z)
    this.body.velocity.set(0, 0, 0)
    this.yaw = yaw
    this.pitch = 0
    this.kick = 0
    this.shake = 0
    this.bob = 0
    this.lift = 0
    this.ground = 0
    this.slow = 0
    this.immune = 0
    this.stride = 0
    this.hurtAt = -99
    this.dead = false
    this.gas = 0
    this.updateCamera(0)
  }

  look(input, scale) {
    this.yaw -= input.dx * LOOK * scale
    this.pitch = Math.max(-1.54, Math.min(1.54, this.pitch - input.dy * LOOK * scale))
  }

  recoil(amount) {
    this.kick += amount
    this.yaw += (Math.random() - 0.5) * amount * 0.6
  }

  update(dt, input) {
    const { g, body } = this
    const { velocity: v, position: p } = body
    const control = input.locked && !this.dead
    const forward = control ? input.axis('KeyW', 'KeyS') : 0
    const strafe = control ? input.axis('KeyD', 'KeyA') : 0
    const moving = forward || strafe
    this.sprinting = control && moving && forward >= 0 && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')) && g.state.get('hunger') > 0

    this.slow = Math.max(0, this.slow - dt)
    this.immune = Math.max(0, this.immune - dt)
    const speed = (this.sprinting ? SPRINT_SPEED : WALK_SPEED) * (this.slow ? 0.5 : 1) * (g.weapons.aiming ? 0.6 : 1) / (Math.hypot(forward, strafe) || 1)
    const sin = Math.sin(this.yaw)
    const cos = Math.cos(this.yaw)
    const wx = (-sin * forward + cos * strafe) * speed
    const wz = (-cos * forward - sin * strafe) * speed
    const blend = 1 - Math.exp(-(body.grounded ? GROUND_ACCEL : AIR_ACCEL) * dt)
    v.x += (wx - v.x) * blend
    v.z += (wz - v.z) * blend
    v.y = body.grounded && control && input.keys.has('Space') ? JUMP_SPEED : v.y - GRAVITY * dt

    const before = p.y
    const falling = v.y
    const air = !body.grounded
    moveBody(body, dt, g.world.query(p.x, p.z, 1.2), STEP_HEIGHT)
    g.world.keepDry(p)
    if (body.grounded && p.y > before + 0.05) this.lift -= p.y - before
    if (air && body.grounded) {
      this.lift -= Math.min(0.25, -falling * 0.02)
      g.audio.step(null, true)
      if (falling < -11) this.damage((-falling - 11) * 9, 'jatuh')
    }
    this.lift *= Math.exp(-11 * dt)
    const low = p.y < 0.05 && !g.build.floorAt(p.x, p.z) ? g.world.groundAt(p.x, p.z) : 0
    this.ground += (low - this.ground) * Math.min(1, dt * 14)

    const ground = Math.hypot(v.x, v.z)
    if (body.grounded && ground > 0.6) {
      this.bob += ground * dt * 1.7
      this.stride += ground * dt
      if (this.stride > (this.sprinting ? 2.5 : 2)) {
        this.stride = 0
        g.audio.step(null, this.sprinting)
        g.noise(p.x, p.z, this.sprinting ? 11 : 4)
      }
    }
    if (!this.dead) this.metabolism(dt)
    this.updateCamera(dt)
  }

  metabolism(dt) {
    const { g } = this
    const { state, inventory } = g
    const p = this.body.position
    const effort = this.sprinting ? 2.2 : 1
    state.add('hunger', -DRAIN.hunger * effort * dt)
    state.add('thirst', -DRAIN.thirst * effort * dt)
    if (state.get('hunger') <= 0) this.damage(DRAIN.starve * dt, 'kelaparan', true)
    if (state.get('thirst') <= 0) this.damage(DRAIN.starve * dt, 'kehausan', true)

    this.safe = g.build.safeAt(p.x, p.z)
    if (this.safe) {
      state.add('battery', GAIN.charge * dt)
      if (state.get('hunger') > 0 && state.get('thirst') > 0 && g.time - this.hurtAt > 4) state.add('health', GAIN.rest * dt)
    }
    if (state.flashlightOn) {
      state.add('battery', -DRAIN.flashlight * dt)
      if (state.get('battery') <= 0) {
        state.setFlashlight(false)
        g.toast('Baterai senter habis', 'bad')
      }
    }

    this.gas = g.world.gasAt(p.x, p.z)
    this.masked = this.gas > 0.15 && inventory.has('mask')
    if (this.gas > 0.15) {
      if (this.masked && state.get('oxygen') > 0) state.add('oxygen', -DRAIN.mask * dt)
      else this.damage(DRAIN.choke * dt, 'gas beracun', true)
      if (!this.warned) {
        this.warned = true
        g.toast(this.masked ? 'Masker terpasang, filter mulai terpakai' : 'GAS BERACUN! Rakit Masker Oksigen dulu', this.masked ? 'info' : 'bad')
      }
    } else {
      this.warned = false
      state.add('oxygen', GAIN.air * dt)
    }
  }

  toggleFlashlight() {
    const { state, inventory } = this.g
    if (!state.flashlightOn && state.get('battery') < 1) {
      if (!inventory.remove('battery')) return this.g.toast('Baterai kosong. Isi di generator atau pakai Battery Cell', 'bad')
      state.add('battery', 50)
    }
    state.setFlashlight(!state.flashlightOn)
    this.g.audio.ui('click')
  }

  damage(amount, cause, quiet = false) {
    if (this.dead || amount <= 0) return
    const { state, audio, bus, time } = this.g
    state.add('health', -amount)
    this.hurtAt = time
    this.pain = Math.min(1, (this.pain ?? 0) + (quiet ? amount * 0.12 : 0.6))
    if (!quiet) {
      audio.hurt()
      this.shake = Math.min(0.6, this.shake + 0.25)
    }
    if (state.get('health') > 0) return
    this.dead = true
    bus.emit('player_died', cause)
  }

  updateCamera(dt) {
    const { camera } = this.g
    const p = this.body.position
    this.kick *= Math.exp(-9 * dt)
    this.shake *= Math.exp(-3.5 * dt)
    this.pain = Math.max(0, (this.pain ?? 0) - dt * 1.4)
    const amp = this.sprinting ? 0.055 : 0.03
    const drop = this.dead ? 1.2 : 0
    this.eye.set(p.x, p.y + EYE_HEIGHT + this.ground + this.lift + Math.sin(this.bob * 2) * amp - drop, p.z)
    const s = this.shake * 0.05
    const r = () => (Math.random() - 0.5) * s
    camera.position.copy(this.eye)
    camera.rotation.set(this.pitch + this.kick + r(), this.yaw + r(), Math.sin(this.bob) * amp * 0.12 + r() + (this.dead ? 0.5 : 0), 'YXZ')
    camera.updateMatrixWorld()
    camera.getWorldDirection(this.dir)
    shared.uFlashPos.value.copy(this.eye).addScaledVector(this.dir, -0.15)
    shared.uFlashPos.value.y -= 0.12
    shared.uFlashDir.value.copy(this.dir)
  }
}
