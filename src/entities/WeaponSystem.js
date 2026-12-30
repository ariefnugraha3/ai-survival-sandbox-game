import * as THREE from 'three'
import { ITEMS } from '../data/items.js'
import { MELEE, WEAPONS, WELD } from '../data/weapons.js'
import { createSolidMaterial } from '../procedural/materials.js'
import { heldModels } from '../procedural/models.js'

const FOV = 74
const FOV_AIM = 50
// the view model is shrunk and pulled close so it can never poke through a wall
const VIEW = 0.34
const ROCKET_SPEED = 36
const SCAN = { cost: 5, radius: 60 }

const dir = new THREE.Vector3()
const from = new THREE.Vector3()
const to = new THREE.Vector3()
const muzzle = new THREE.Vector3()

export class WeaponSystem {
  constructor(g) {
    this.g = g
    this.mags = {}
    this.self = new THREE.Vector3()
    const material = createSolidMaterial(this.self)
    this.holder = new THREE.Group()
    this.models = {}
    for (const [id, make] of Object.entries(heldModels)) {
      const mesh = new THREE.Mesh(make(), material)
      mesh.visible = false
      mesh.frustumCulled = false
      this.holder.add(mesh)
      this.models[id] = mesh
    }
    this.holder.scale.setScalar(VIEW)
    g.camera.add(this.holder)
    this.rockets = []
    this.reset()
  }

  reset(mags = {}) {
    this.mags = { ...mags }
    this.cool = 0
    this.reloading = 0
    this.swing = 0
    this.back = 0
    this.raise = 1
    this.zoom = 0
    this.bloom = 0
    this.rockets.length = 0
    this.current = undefined
    this.aiming = false
  }

  get gun() {
    return WEAPONS[this.current] ?? null
  }

  get quiet() {
    return this.g.inventory.has('silencer')
  }

  modelFor(id) {
    if (!id) return 'hands'
    if (this.models[id]) return id
    return ITEMS[id].type === 'bangunan' ? 'tool' : 'hands'
  }

  equip(id) {
    this.current = id
    this.raise = 1
    this.reloading = 0
    this.swing = 0
    this.aiming = false
    const name = this.modelFor(id)
    for (const [key, mesh] of Object.entries(this.models)) mesh.visible = key === name
  }

  update(dt, input, active) {
    const { g } = this
    const held = g.inventory.held
    if (held !== this.current) this.equip(held)
    this.cool = Math.max(0, this.cool - dt)
    this.bloom = Math.max(0, this.bloom - dt * 0.09)

    const { gun } = this
    if (this.reloading > 0) {
      this.reloading -= dt
      if (this.reloading <= 0) this.finishReload()
    }
    const fire = active && input.buttons.has(0)
    const click = active && input.clicked.has(0)
    this.aiming = active && !!gun && input.buttons.has(2) && !this.reloading
    const building = held && ITEMS[held].type === 'bangunan'
    if (active && building && input.pressed.has('KeyR')) g.build.rot = (g.build.rot + 1) % 4
    g.build.preview(active && building ? held : null, g.player.eye, g.player.dir)

    if (gun) {
      if (active && input.pressed.has('KeyR')) this.reload()
      if ((gun.auto ? fire : click) && !this.cool) this.shoot(gun)
    } else if (building) {
      if (click && g.build.confirm()) g.inventory.remove(held)
    } else if (held === 'welder') {
      if (fire) this.weld(dt)
    } else if (held === 'scanner') {
      if (click && !this.cool) this.scan()
    } else if (held && ITEMS[held].use) {
      if (click && !this.cool) this.consume(held)
    } else if (click && !this.cool) {
      this.cool = MELEE.cooldown
      this.swing = 1
      setTimeout(() => this.strike(held === 'crowbar' ? MELEE.damage : 6), 130)
    }
    this.fly(dt)
    this.animate(dt)
  }

  muzzleAt(length) {
    const { camera } = this.g
    return muzzle.set(this.holder.position.x, this.holder.position.y + 0.02, this.holder.position.z - length * VIEW).applyMatrix4(camera.matrixWorld)
  }

  shoot(gun) {
    const { g } = this
    if (this.reloading > 0) return
    if (!(this.mags[this.current] > 0)) {
      this.cool = 0.25
      g.audio.tone(null, { gain: 0.1, time: 0.05, type: 'square', from: 1400, to: 700 })
      return this.reload()
    }
    this.mags[this.current]--
    this.cool = 60 / gun.rpm
    const { eye } = g.player
    this.muzzleAt(0.75)
    const spread = (gun.spread + this.bloom) * (this.aiming ? 0.4 : 1) * (g.player.sprinting ? 1.7 : 1)
    this.bloom = Math.min(0.03, this.bloom + gun.kick * 0.25)
    if (gun.splash) {
      this.rockets.push({ pos: muzzle.clone(), vel: g.player.dir.clone().multiplyScalar(ROCKET_SPEED), life: 4, gun })
    } else {
      let hits = 0
      let blocked = false
      for (let i = 0; i < (gun.pellets ?? 1); i++) {
        dir.copy(g.player.dir)
        dir.x += (Math.random() - 0.5) * spread * 2
        dir.y += (Math.random() - 0.5) * spread * 2
        dir.z += (Math.random() - 0.5) * spread * 2
        dir.normalize()
        const wall = g.world.raycast(eye, dir, gun.range)
        const mark = g.robots.trace(eye, dir, wall.t)
        to.copy(eye).addScaledVector(dir, mark ? mark.t : wall.t)
        if (i < 5) g.fx.beam(muzzle, to, [1.8, 1.2, 0.5], 0.018, 0.05)
        if (mark) {
          const fall = 1 - Math.max(0, mark.t / gun.range - 0.4) * 0.8
          if (mark.robot.hit(gun.damage * fall, { from: eye, light: gun.light }) < 0) blocked = true
          else hits++
          g.fx.sparks(to.x, to.y, to.z, 4)
        } else if (wall.hit) g.fx.sparks(to.x - dir.x * 0.05, to.y - dir.y * 0.05, to.z - dir.z * 0.05, 3, [1.6, 1.2, 0.8])
      }
      if (hits || blocked) g.bus.emit('hit_marker', blocked && !hits ? 'blocked' : 'hit')
    }
    this.back = Math.min(1.4, this.back + gun.kick * 22)
    g.player.recoil(gun.kick * (this.aiming ? 0.65 : 1))
    const mute = this.quiet
    g.fx.flash(muzzle.x, muzzle.y, muzzle.z, mute ? [1, 0.7, 0.4] : [4, 2.6, 1.1], mute ? 5 : 13, 0.07)
    if (!mute) g.fx.burst(g.fx.hot, muzzle.x, muzzle.y, muzzle.z, 3, { color: [4, 2.4, 0.8], speed: 1, life: 0.05, size: 0.16, gravity: 0, up: 0 })
    g.fx.burst(g.fx.smoke, muzzle.x, muzzle.y, muzzle.z, 1, { color: [0.2, 0.2, 0.2], alpha: 0.2, speed: 0.4, life: 0.5, size: 0.08, grow: 0.4, gravity: -0.5, up: 0.2 })
    g.audio.shot(this.current, null, mute)
    g.noise(eye.x, eye.z, gun.noise * (mute ? 0.5 : 1), true)
    if (!this.mags[this.current]) this.reload(true)
  }

  reload(quietly = false) {
    const { g, gun } = this
    if (!gun || this.reloading > 0 || (this.mags[this.current] ?? 0) >= gun.mag) return
    if (!g.inventory.has(gun.ammo)) {
      if (!quietly) g.toast(`${ITEMS[gun.ammo].name} habis`, 'bad')
      return
    }
    this.reloading = gun.reload
    g.audio.clang(null, 0.06)
  }

  finishReload() {
    const { g, gun } = this
    this.reloading = 0
    if (!gun) return
    const have = this.mags[this.current] ?? 0
    const take = Math.min(gun.mag - have, g.inventory.count(gun.ammo))
    if (take > 0 && g.inventory.remove(gun.ammo, take)) this.mags[this.current] = have + take
    g.audio.clang(null, 0.09)
  }

  strike(damage) {
    const { g } = this
    if (g.mode !== 'play') return
    const { eye } = g.player
    const wall = g.world.raycast(eye, g.player.dir, MELEE.range)
    const mark = g.robots.trace(eye, g.player.dir, wall.t, 0.35)
    g.noise(eye.x, eye.z, MELEE.noise)
    if (!mark && !wall.hit) return
    to.copy(eye).addScaledVector(g.player.dir, mark ? mark.t : wall.t)
    g.audio.clang(to, 0.2)
    g.fx.sparks(to.x, to.y, to.z, mark ? 9 : 4)
    g.player.shake = Math.max(g.player.shake, 0.12)
    if (mark) g.bus.emit('hit_marker', mark.robot.hit(damage, { from: eye, light: true }) < 0 ? 'blocked' : 'hit')
  }

  weld(dt) {
    const { g } = this
    if (g.state.get('battery') <= 0) return
    g.state.add('battery', -WELD.drain * dt)
    const { eye } = g.player
    const wall = g.world.raycast(eye, g.player.dir, WELD.range)
    const mark = g.robots.trace(eye, g.player.dir, wall.t, 0.2)
    this.muzzleAt(0.6)
    to.copy(eye).addScaledVector(g.player.dir, mark ? mark.t : Math.min(wall.t, 0.9))
    if (Math.random() < dt * 40) {
      g.fx.beam(muzzle, to, [0.6, 1.6, 4], 0.02, 0.05)
      g.fx.flash(to.x, to.y, to.z, [1, 1.7, 3.4], 7, 0.06)
      if (mark || wall.hit) g.fx.sparks(to.x, to.y, to.z, 3)
      g.audio.weld(to)
    }
    if (mark) mark.robot.hit(WELD.dps * dt, { factor: 1 })
    if (Math.random() < dt * 3) g.noise(eye.x, eye.z, WELD.noise * (this.quiet ? 0.5 : 1))
  }

  scan() {
    const { g } = this
    this.cool = 1.5
    if (g.state.get('battery') < SCAN.cost) return g.toast('Baterai tidak cukup', 'bad')
    g.state.add('battery', -SCAN.cost)
    const p = g.player.body.position
    const n = g.loot.scan(p.x, p.z, SCAN.radius)
    g.audio.tone(null, { gain: 0.16, time: 0.7, from: 500, to: 2200 })
    g.toast(`${n} rongsokan ditandai di mini-map`, 'info')
  }

  consume(id) {
    const { g } = this
    const [[stat, amount]] = Object.entries(ITEMS[id].use)
    if (g.state.get(stat) > 99) return g.toast('Belum dibutuhkan', 'info')
    if (!g.inventory.remove(id)) return
    this.cool = 0.6
    this.swing = 0.6
    g.state.add(stat, amount)
    g.audio.ui('pick')
  }

  fly(dt) {
    const { g } = this
    this.rockets = this.rockets.filter((r) => {
      r.life -= dt
      const speed = r.vel.length()
      dir.copy(r.vel).divideScalar(speed)
      const step = speed * dt
      const wall = g.world.raycast(r.pos, dir, step)
      const mark = g.robots.trace(r.pos, dir, wall.t, 0.2)
      from.copy(r.pos)
      r.pos.addScaledVector(dir, mark ? mark.t : wall.t)
      g.fx.beam(from, r.pos, [3, 1.4, 0.4], 0.09, 0.09)
      g.fx.burst(g.fx.smoke, r.pos.x, r.pos.y, r.pos.z, 1, { color: [0.16, 0.15, 0.14], alpha: 0.4, speed: 0.4, life: 0.9, size: 0.25, grow: 0.9, gravity: 0, up: 0 })
      g.fx.flash(r.pos.x, r.pos.y, r.pos.z, [2.6, 1.2, 0.4], 9, 0.05)
      if (!mark && !wall.hit && r.life > 0) return true
      this.explode(r.pos, r.gun)
      return false
    })
  }

  explode(at, gun) {
    const { g } = this
    g.fx.explosion(at.x, at.y, at.z, 1.25)
    g.audio.explosion(at)
    let hit = false
    for (const e of [...g.robots.list]) {
      const d = e.center.distanceTo(at)
      if (d > gun.splash) continue
      e.hit(gun.damage * (1 - (d / gun.splash) * 0.7), { factor: 1 })
      hit = true
    }
    if (hit) g.bus.emit('hit_marker', 'hit')
    const d = g.player.eye.distanceTo(at)
    if (d < gun.splash) g.player.damage(70 * (1 - d / gun.splash), 'ledakan sendiri')
    g.player.shake = Math.max(g.player.shake, Math.min(1.4, 14 / (d + 4)))
    g.noise(at.x, at.z, gun.noise)
  }

  animate(dt) {
    const { g } = this
    const { player, camera } = g
    this.raise = Math.max(0, this.raise - dt * 4)
    this.swing = Math.max(0, this.swing - dt * 2.8)
    this.back *= Math.exp(-13 * dt)
    this.zoom += ((this.aiming ? 1 : 0) - this.zoom) * Math.min(1, dt * 13)
    const z = this.zoom
    const bob = player.sprinting ? 0.03 : 0.012
    const sway = Math.sin(player.bob) * bob * (1 - z)
    const dip = this.reloading > 0 ? Math.sin(Math.min(1, this.reloading / 0.5) * Math.PI * 0.5) * 0.22 : 0
    const hit = Math.sin(this.swing * Math.PI)
    const x = 0.24 * (1 - z) + sway
    const y = -0.2 + z * 0.09 - Math.abs(Math.cos(player.bob)) * bob * (1 - z) - this.raise * 0.35 - dip - hit * 0.06
    this.holder.position.set(x * VIEW, y * VIEW, (-0.5 + z * 0.06 + this.back * 0.07 - hit * 0.25) * VIEW)
    this.holder.rotation.set(this.back * 0.09 - hit * 1.1 - dip * 1.6 + (player.sprinting ? -0.12 : 0), 0.05 * (1 - z) + (player.sprinting ? 0.25 : 0), hit * 0.4 - dip)
    const fov = FOV - (FOV - FOV_AIM) * z + (player.sprinting ? 4 : 0)
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 14)
      camera.updateProjectionMatrix()
    }
    g.world.lightAt(player.eye.x, player.eye.y, player.eye.z, dir)
    // indoors the lamps always burn, outside the shader follows the street lamps
    if (dir.x > 8) dir.x -= 16
    const night = g.daylight.night
    this.self.lerp(dir.multiplyScalar(0.5).addScalar(night * (g.state.flashlightOn ? 0.2 : 0.03)), Math.min(1, dt * 6))
  }
}
