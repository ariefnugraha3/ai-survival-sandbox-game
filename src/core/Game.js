import * as THREE from 'three'
import { DISTRICTS, GAS_FOG } from '../data/districts.js'
import { ITEMS } from '../data/items.js'
import { PlayerFPV } from '../entities/PlayerFPV.js'
import { RobotManager } from '../entities/RobotManager.js'
import { WeaponSystem } from '../entities/WeaponSystem.js'
import { AudioEngine } from '../procedural/AudioEngine.js'
import { Effects } from '../procedural/Effects.js'
import { pools } from '../procedural/InstancePool.js'
import { Post } from '../procedural/Post.js'
import { SunShadow } from '../procedural/SunShadow.js'
import { View } from '../procedural/View.js'
import { createSkyMaterial, setupMaterials, shared } from '../procedural/materials.js'
import { createNoiseTexture, createSkylineTexture, createTextures } from '../procedural/textures.js'
import { BuildSystem } from '../world/BuildSystem.js'
import { CityShift } from '../world/CityShift.js'
import { Hazards } from '../world/Hazards.js'
import { LootSystem } from '../world/LootSystem.js'
import { World } from '../world/World.js'
import { CENTER_X, CENTER_Z } from '../world/grid.js'
import { Daylight } from './Daylight.js'
import { EventBus } from './EventBus.js'
import { GameState } from './GameState.js'
import { Input } from './Input.js'
import { Interaction } from './Interaction.js'
import { InventoryManager } from './InventoryManager.js'
import { Objectives } from './Objectives.js'
import { Governor, isAuto, presetOf, resolveQuality, tierBelow } from './Quality.js'
import { SaveLoad, Settings } from './SaveLoad.js'

const MAX_STEP = 0.05
const AUTOSAVE = 25
const LOST_ON_DEATH = 0.5
const KEPT = new Set(['alat', 'pasif', 'senjata'])
const FOG = { day: 0.0026, night: 0.0052, gas: 0.05 }

export class Game {
  constructor(canvas) {
    this.bus = EventBus
    this.quality = resolveQuality()
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
    this.renderer.toneMapping = THREE.NoToneMapping
    // asking for the link status makes the browser wait for the gpu
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV
    this.scene = new THREE.Scene()
    this.scene.matrixWorldAutoUpdate = false
    this.view = new View()
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.05, 900)
    this.scene.add(this.camera)

    setupMaterials(this.quality)
    const { color, normal } = createTextures(this.quality.texture, this.quality.detail)
    for (const t of [color, normal]) if (t) t.anisotropy = Math.min(this.quality.anisotropy, this.renderer.capabilities.getMaxAnisotropy())
    shared.uMap.value = color
    shared.uNorm.value = normal
    shared.uNoise.value = createNoiseTexture()
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), createSkyMaterial(createSkylineTexture()))
    // drawn after the city so hidden sky costs nothing
    this.sky.renderOrder = 2
    this.sky.frustumCulled = false
    this.scene.add(this.sky)
    this.daylight = new Daylight()
    this.shadow = new SunShadow(this.renderer, this.quality)
    this.post = this.quality.post ? new Post(this.renderer, this.quality) : null

    this.time = 0
    this.ticks = 0
    this.mode = 'menu'
    this.stats = { kills: 0 }
    this.haze = new THREE.Color(1, 1, 1)
    this.hazeTarget = new THREE.Color()
    this.gas = 0
    this.shade = 1
    this.sunSpot = new THREE.Vector3()
    this.alarm = 0
    this.state = new GameState()
    this.inventory = new InventoryManager()
    this.audio = new AudioEngine()
    this.audio.volume = Settings.values.volume
    this.input = new Input(canvas)
    this.world = new World(this.scene, this.quality)
    this.world.shadow = this.shadow
    this.fx = new Effects(this.scene, this.quality)
    this.loot = new LootSystem(this)
    this.build = new BuildSystem(this)
    this.hazards = new Hazards(this)
    this.robots = new RobotManager(this)
    for (const pool of [...Object.values(this.loot.pools), ...Object.entries(this.build.pools).filter(([name]) => name !== 'turrethead').map(([, pool]) => pool)]) this.shadow.addPool(pool)
    for (const pool of [this.build.pools.turrethead, this.hazards.arms, this.robots.drones, this.robots.sweepers]) this.shadow.addPool(pool, true)
    this.weapons = new WeaponSystem(this)
    this.player = new PlayerFPV(this)
    this.cycle = new CityShift(this)
    this.interaction = new Interaction(this)
    this.objectives = new Objectives(this)
    this.governor = new Governor(this.renderer, { onEdges: () => this.easeEdges(), onScale: () => this.fit(), onTier: () => this.stepDown() })
    this.world.onLayout = (cx, cz) => {
      this.loot.sync(cx, cz)
      this.hazards.sync(cx, cz)
    }

    this.input.onKey = (code) => this.key(code)
    this.input.onUnlock = () => this.mode === 'play' && this.setMode('pause')
    this.bus.on('player_died', (cause) => this.die(cause))
    addEventListener('beforeunload', () => this.save())
    document.addEventListener('visibilitychange', () => document.hidden && this.save())

    this.begin(SaveLoad.load(), true)
    this.tune(this.quality)
    this.warm()
  }

  // switches the preset, textures and models already made keep their detail until the next start
  tune(quality) {
    const old = this.quality
    this.quality = this.world.quality = quality
    setupMaterials(quality)
    if (!quality.post) this.post?.dispose()
    if (quality.post && this.post) this.post.tune(quality)
    this.post = quality.post ? this.post ?? new Post(this.renderer, quality) : null
    this.shadow.tune(quality)
    this.daylight.step = quality.sunStep
    this.fx.dust.visible = quality.dust > 0
    document.querySelector('#vignette').hidden = !quality.post
    if (old.radius !== quality.radius) this.world.center = null
    this.governor.reset(quality)
    this.fit()
  }

  // smooths edges in the last pass instead of drawing every pixel four times
  easeEdges() {
    if (!this.post?.main.samples) return false
    this.post.tune({ ...this.quality, samples: 0 })
    return true
  }

  stepDown() {
    const name = isAuto() ? tierBelow(this.quality.name) : null
    if (!name) return
    Settings.set('learned', name)
    this.tune(presetOf(name))
    this.toast(`Grafis diturunkan ke ${name} supaya tetap lancar`)
  }

  // draws everything once behind the loading text, so no shader is built in the middle of a fight
  warm() {
    const hidden = []
    this.scene.traverse((o) => {
      if (!o.visible || o.count === 0) hidden.push([o, o.visible, o.count])
      o.visible = true
      if (o.count === 0) o.count = 1
    })
    this.camera.updateMatrixWorld()
    this.draw()
    for (const [o, visible, count] of hidden) {
      o.visible = visible
      if (count === 0) o.count = 0
    }
  }

  draw() {
    if (this.post) this.post.render(this.scene, this.camera)
    else this.renderer.render(this.scene, this.camera)
  }

  toast(text, tone = 'info', life = 5.5) {
    this.bus.emit('toast', { text, tone, life })
  }

  noise(x, z, radius, loud = false) {
    this.robots.noise(x, z, radius, loud)
    const p = this.player.body.position
    const near = Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / 25)
    this.noiseLevel = Math.max(this.noiseLevel, Math.min(100, radius * 1.7 * near))
  }

  // demo = world shown behind the main menu
  begin(save, demo = false) {
    const seed = save?.seed ?? Math.floor(Math.random() * 1e9)
    this.noiseLevel = 0
    this.saveIn = AUTOSAVE
    this.time = save?.time ?? 0
    this.stats = { kills: save?.kills ?? 0 }
    this.fx.clear()
    this.robots.clear()
    this.interaction.clear()
    this.build.reset()
    this.loot.reset()
    this.world.clearDynamic()
    this.world.setRegion(seed, save?.epoch ?? 0)
    this.build.reset(save?.pieces)
    this.loot.reset(save?.taken, save?.bags)
    this.cycle.reset(save?.cycle)
    this.objectives.reset(save?.objective)
    this.state.load(save?.stats)
    this.state.setFlashlight(false)
    this.inventory.load(save?.inventory)
    this.weapons.reset(save?.mags)
    const p = save?.player ?? { x: CENTER_X, z: CENTER_Z + 6, yaw: 0, y: 0 }
    this.player.reset(p.x, p.z, p.yaw, p.y)
    if (!save) {
      this.inventory.add('water', 2)
      this.inventory.add('food', 1)
      this.inventory.add('battery', 1)
    }
    this.world.update(p.x, p.z)
    if (!demo) this.save()
  }

  save() {
    if (this.mode === 'menu' || this.player.dead) return
    const { position: p } = this.player.body
    SaveLoad.save({
      seed: this.world.region.seed,
      epoch: this.world.region.epoch,
      time: this.time,
      kills: this.stats.kills,
      player: { x: p.x, y: p.y, z: p.z, yaw: this.player.yaw },
      stats: this.state.stats,
      inventory: this.inventory.serialize(),
      mags: this.weapons.mags,
      pieces: this.build.serialize(),
      taken: [...this.loot.taken],
      bags: this.loot.bags.map(({ x, z, items }) => ({ x, z, items })),
      cycle: this.cycle.serialize(),
      objective: this.objectives.serialize(),
    })
  }

  setMode(mode) {
    if (this.mode === mode) return
    this.mode = mode
    if (mode !== 'play') this.input.unlock()
    this.bus.emit('mode_changed', mode)
  }

  async play(fresh = false) {
    this.audio.start()
    if (fresh) {
      SaveLoad.clear()
      this.begin(null)
    }
    if (this.player.dead) return
    this.setMode('play')
    if (!(await this.input.lock()) && this.mode === 'play') this.setMode('pause')
  }

  quitToMenu() {
    this.save()
    this.setMode('menu')
  }

  key(code) {
    if (code === 'KeyM' && this.mode === 'play') this.bus.emit('map_toggled')
    else if (code === 'Tab') {
      if (this.mode === 'play') this.openInventory()
      else if (this.mode === 'inventory') this.play()
    } else if (code === 'Escape' && this.mode === 'inventory') this.play()
    else if (this.mode === 'inventory' && /^Digit\d$/.test(code)) this.bus.emit('inventory_digit', (Number(code[5]) + 9) % 10)
  }

  openInventory() {
    if (this.mode === 'play' && !this.player.dead) this.setMode('inventory')
  }

  die(cause) {
    const { position: p } = this.player.body
    const lost = {}
    for (const [id, n] of [...this.inventory.items]) {
      const drop = Math.floor(n * LOST_ON_DEATH)
      if (drop > 0 && !KEPT.has(ITEMS[id].type)) {
        lost[id] = drop
        this.inventory.remove(id, drop)
      }
    }
    if (Object.keys(lost).length) this.loot.dropBag(p.x, p.z, lost)
    this.deathCause = cause
    this.setMode('dead')
  }

  respawn() {
    const gen = this.build.generator
    const at = this.world.freeNear(gen ? gen.x + 3 : CENTER_X, gen ? gen.z + 3 : CENTER_Z + 6, 6)
    this.player.reset(at.x, at.z, 0)
    for (const s of ['health', 'battery', 'oxygen']) this.state.set(s, 70)
    for (const s of ['hunger', 'thirst']) this.state.set(s, Math.max(45, this.state.get(s)))
    for (const e of this.robots.list) if (e.state === 'chase') e.state = e.raid ? 'raid' : 'patrol'
    this.play()
  }

  shiftCity() {
    const { region } = this.world
    this.audio.shift()
    this.player.shake = 1.5
    this.loot.reset([], this.loot.bags.map(({ x, z, items }) => ({ x, z, items })))
    this.robots.clear()
    this.world.setRegion(region.seed, region.epoch + 1)
    const p = this.player.body.position
    if (!this.world.open(Math.floor(p.x / 3), Math.floor(p.z / 3), false)) {
      const at = this.world.freeNear(p.x, p.z)
      p.set(at.x, 0, at.z)
    }
    for (const b of this.loot.bags) Object.assign(b, this.world.freeNear(b.x, b.z))
    this.world.update(p.x, p.z)
  }

  resize() {
    this.governor.limits(this.quality)
    this.fit()
  }

  fit() {
    const w = innerWidth
    const h = innerHeight
    this.renderer.setSize(w, h, false)
    this.post?.resize(this.renderer.domElement.width, this.renderer.domElement.height)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.fx.resize(this.renderer.domElement.height, this.camera.fov)
  }

  controls() {
    const { input, inventory, player } = this
    if (this.mode !== 'play' || !input.locked) return
    player.look(input, Settings.values.sensitivity * (this.weapons.aiming ? 0.6 : 1))
    for (let i = 0; i < 10; i++) if (input.pressed.has(`Digit${(i + 1) % 10}`)) inventory.select(i)
    if (input.wheel) inventory.select(inventory.selected + input.wheel)
    if (input.pressed.has('KeyF')) player.toggleFlashlight()
  }

  simulate(dt) {
    const active = this.mode === 'play' && this.input.locked
    this.time += dt
    this.controls()
    this.cycle.update(dt)
    this.player.update(dt, this.input)
    this.robots.update(dt)
    this.build.update(dt)
    this.interaction.update(dt, this.input, active)
    this.weapons.update(dt, this.input, active)
    this.hazards.update(dt, this.time)
    this.objectives.update(dt)
    if (this.build.powered && Math.random() < dt * 0.5) this.noiseLevel = Math.max(this.noiseLevel, this.player.safe ? 30 : 0)
    this.noiseLevel = Math.max(0, this.noiseLevel - dt * 26)
    this.audio.music(dt, this.cycle.phase === 'wave')
    this.saveIn -= dt
    if (this.saveIn < 0) {
      this.saveIn = AUTOSAVE
      this.save()
    }
  }

  // slow orbit over the base behind the menu
  orbit(dt) {
    this.time += dt
    const a = this.time * 0.05
    const gen = this.build.generator
    const [cx, cz] = [gen?.x ?? CENTER_X, gen?.z ?? CENTER_Z]
    this.camera.position.set(cx + Math.sin(a) * 13, 4.6, cz + Math.cos(a) * 13)
    this.camera.lookAt(cx - Math.sin(a) * 30, 5.5, cz - Math.cos(a) * 30)
    this.camera.updateMatrixWorld()
    this.player.eye.copy(this.camera.position)
    this.hazards.update(0, this.time)
    this.build.update(dt)
  }

  atmosphere(dt) {
    const { player, cycle, daylight } = this
    const menu = this.mode === 'menu'
    const eye = menu ? this.camera.position : player.eye
    const D = DISTRICTS[this.world.district(eye.x, eye.z)]
    const k = Math.min(1, dt * 1.5)
    daylight.update(this.time)
    this.haze.lerp(this.hazeTarget.setRGB(...D.haze), k)
    this.gas += ((menu ? 0 : player.gas) - this.gas) * k
    const alarm = cycle.phase === 'warning' || cycle.phase === 'settle' ? 1 : cycle.phase === 'wave' ? 0.45 : 0
    this.alarm += (alarm - this.alarm) * k
    const pulse = this.alarm * (0.55 + 0.45 * Math.sin(this.time * 3.4))
    const dark = 1 - cycle.dark * 0.85
    shared.uTime.value = this.time
    for (const key of ['uSunColor', 'uSky', 'uGround', 'uZenith', 'uHorizon', 'uGlow']) shared[key].value.multiplyScalar(dark)
    for (const key of ['uSky', 'uHorizon']) shared[key].value.multiply(this.haze)
    shared.uAlarm.value.setRGB(pulse * 0.24, pulse * 0.025, pulse * 0.015)
    shared.uBake.value = daylight.lamps * dark * (1 - this.alarm * 0.35)
    const day = 1 - daylight.night * 0.88
    shared.uGas.value.set(GAS_FOG[0] * day, GAS_FOG[1] * day, GAS_FOG[2] * day, this.gas * 0.86)
    const fog = FOG.day + (FOG.night - FOG.day) * daylight.night
    shared.uFogD.value = (fog + (FOG.gas - fog) * this.gas) * this.quality.fog

    // the eye adapts when stepping under a roof
    const roofed = !menu && eye.y < 4 && this.world.inside(eye.x, eye.z)
    this.shade += ((roofed ? 1.4 : 1) - this.shade) * Math.min(1, dt * 1.2)
    shared.uExposure.value = daylight.exposure * this.shade

    const torch = !menu && this.state.flashlightOn ? Math.min(1, 0.35 + this.state.get('battery') / 25) : 0
    shared.uFlashColor.value.setRGB(3 * torch, 2.75 * torch, 2.35 * torch)
    if (this.gas > 0.3 && Math.random() < dt * 5) this.fx.gas(eye.x + (Math.random() - 0.5) * 18, 0.6 + Math.random() * 2, eye.z + (Math.random() - 0.5) * 18)
    this.world.shineLamps(eye)
    return eye
  }

  // moves the sun into screen space for the light shafts
  spotSun(eye) {
    const { uSunSpot: { value: spot }, uBright } = this.post.final.uniforms
    const { x, y, z } = this.sunSpot.copy(shared.uSunDir.value).multiplyScalar(100).add(eye).project(this.camera)
    const facing = shared.uSunDir.value.dot(this.player.dir)
    spot.set(x * 0.5 + 0.5, y * 0.5 + 0.5, z < 1 ? shared.uSunColor.value.r * 0.16 : 0, this.mode === 'menu' ? 0 : Math.max(0, Math.min(1, (facing - 0.35) * 2.5)) * (1 - this.gas))
    // how bright the open sky is around there
    const haze = Math.exp(-Math.max(shared.uSunDir.value.y, 0) * 4.6)
    const [low, high, glow] = [shared.uHorizon.value, shared.uZenith.value, shared.uGlow.value]
    const luma = (k) => (high[k] + (low[k] - high[k]) * haze + glow[k] * (0.04 + 0.1 * haze)) * { r: 0.2126, g: 0.7152, b: 0.0722 }[k]
    uBright.value = 1 / Math.max(0.01, luma('r') + luma('g') + luma('b'))
  }

  frame(ms) {
    const now = performance.now()
    const raw = ms - (this.last ?? ms)
    this.last = ms
    const dt = Math.min(raw / 1000, MAX_STEP)
    if (this.mode === 'play' || this.mode === 'inventory' || this.mode === 'dead') this.simulate(dt)
    else if (this.mode === 'menu') this.orbit(dt)
    this.weapons.holder.visible = this.mode !== 'menu' && this.mode !== 'dead'
    this.input.endFrame()
    const eye = this.atmosphere(dt)
    this.camera.updateMatrixWorld()
    this.world.update(eye.x, eye.z)
    this.loot.update()
    if (this.mode !== 'pause') this.fx.update(dt, eye, this.build.lights([]))
    const gen = this.build.powered ? this.build.generator : null
    if (this.ticks++ % 3 === 0) this.audio.listen(eye, this.player.dir, this.mode === 'pause' || this.mode === 'menu' ? null : gen, this.mode === 'play' ? this.robots.nearest(4) : [])
    this.governor.begin()
    this.view.set(this.camera, this.renderer.domElement.height, this.quality.blur)
    this.world.look(this.view)
    for (const pool of pools) pool.cull(this.view, this.quality.props)
    this.shadow.update(eye, shared.uSunDir.value, shared.uSunColor.value.r + shared.uSunColor.value.b)
    if (this.post) this.spotSun(eye)
    this.draw()
    this.governor.end()
    if (this.mode === 'play') this.governor.sample(raw, performance.now() - now)
  }
}
