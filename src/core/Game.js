import * as THREE from 'three'
import { DISTRICTS, GAS_FOG } from '../data/districts.js'
import { ITEMS } from '../data/items.js'
import { PlayerFPV } from '../entities/PlayerFPV.js'
import { RobotManager } from '../entities/RobotManager.js'
import { WeaponSystem } from '../entities/WeaponSystem.js'
import { AudioEngine } from '../procedural/AudioEngine.js'
import { Effects } from '../procedural/Effects.js'
import { createSkyMaterial, shared } from '../procedural/materials.js'
import { createSkylineTexture, createTextureArray } from '../procedural/textures.js'
import { BuildSystem } from '../world/BuildSystem.js'
import { CityShift } from '../world/CityShift.js'
import { Hazards } from '../world/Hazards.js'
import { LootSystem } from '../world/LootSystem.js'
import { World } from '../world/World.js'
import { CENTER } from '../world/grid.js'
import { EventBus } from './EventBus.js'
import { GameState } from './GameState.js'
import { Input } from './Input.js'
import { Interaction } from './Interaction.js'
import { InventoryManager } from './InventoryManager.js'
import { Objectives } from './Objectives.js'
import { DynamicResolution, resolveQuality } from './Quality.js'
import { SaveLoad, Settings } from './SaveLoad.js'

const MAX_STEP = 0.05
const AUTOSAVE = 25
const LOST_ON_DEATH = 0.5
const KEPT = new Set(['alat', 'pasif', 'senjata'])
const FOG = 0.0205

export class Game {
  constructor(canvas) {
    this.bus = EventBus
    this.quality = resolveQuality()
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality.antialias, powerPreference: 'high-performance', stencil: false })
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.05, 260)
    this.scene.add(this.camera)

    shared.uMap.value = createTextureArray(this.quality.texture)
    this.sky = new THREE.Mesh(new THREE.CylinderGeometry(180, 180, 210, 40, 1, true), createSkyMaterial(createSkylineTexture()))
    this.sky.renderOrder = -10
    this.sky.frustumCulled = false
    this.scene.add(this.sky)

    this.time = 0
    this.mode = 'menu'
    this.stats = { kills: 0 }
    this.fogColor = new THREE.Color()
    this.fogTarget = new THREE.Color()
    this.gasColor = new THREE.Color(...GAS_FOG)
    this.fogDensity = FOG
    this.alarm = 0
    this.state = new GameState()
    this.inventory = new InventoryManager()
    this.audio = new AudioEngine()
    this.audio.volume = Settings.values.volume
    this.input = new Input(canvas)
    this.world = new World(this.scene, this.quality)
    this.fx = new Effects(this.scene, this.quality)
    this.loot = new LootSystem(this)
    this.build = new BuildSystem(this)
    this.hazards = new Hazards(this)
    this.robots = new RobotManager(this)
    this.weapons = new WeaponSystem(this)
    this.player = new PlayerFPV(this)
    this.cycle = new CityShift(this)
    this.interaction = new Interaction(this)
    this.objectives = new Objectives(this)
    this.resolution = new DynamicResolution(this.renderer, this.quality, () => this.resize())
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
    this.resize()
  }

  toast(text, tone = 'info') {
    this.bus.emit('toast', { text, tone })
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
    const p = save?.player ?? { x: CENTER, z: CENTER + 6, yaw: 0, y: 0 }
    this.player.reset(p.x, p.z, p.yaw, p.y)
    if (!save) {
      this.inventory.add('water', 2)
      this.inventory.add('food', 1)
      this.inventory.add('battery', 1)
    }
    this.fogColor.setRGB(...DISTRICTS[this.world.district(p.x, p.z)].fog)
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
      objective: this.objectives.step,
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
    if (code === 'Tab') {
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
    const at = this.world.freeNear(gen ? gen.x + 3 : CENTER, gen ? gen.z + 3 : CENTER + 6, 6)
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
    const w = innerWidth
    const h = innerHeight
    this.renderer.setSize(w, h, false)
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
    this.objectives.update()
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
    const [cx, cz] = [gen?.x ?? CENTER, gen?.z ?? CENTER]
    this.camera.position.set(cx + Math.sin(a) * 13, 4.6, cz + Math.cos(a) * 13)
    this.camera.lookAt(cx - Math.sin(a) * 30, 5.5, cz - Math.cos(a) * 30)
    this.camera.updateMatrixWorld()
    this.player.eye.copy(this.camera.position)
    this.hazards.update(0, this.time)
    this.build.update(dt)
  }

  atmosphere(dt) {
    const { player, cycle } = this
    const eye = this.mode === 'menu' ? this.camera.position : player.eye
    const D = DISTRICTS[this.world.district(eye.x, eye.z)]
    const gas = this.mode === 'menu' ? 0 : player.gas
    const k = Math.min(1, dt * 1.5)
    this.fogColor.lerp(this.fogTarget.setRGB(...D.fog).lerp(this.gasColor, gas * 0.85), k)
    const alarm = cycle.phase === 'warning' || cycle.phase === 'settle' ? 1 : cycle.phase === 'wave' ? 0.45 : 0
    this.alarm += (alarm - this.alarm) * k
    const pulse = this.alarm * (0.55 + 0.45 * Math.sin(this.time * 3.4))
    const dark = 1 - cycle.dark * 0.9
    shared.uTime.value = this.time
    shared.uFog.value.copy(this.fogColor).multiplyScalar(dark)
    shared.uFog.value.r += pulse * 0.05
    this.fogDensity += (FOG * (1 + gas * 2.6) * this.quality.fog - this.fogDensity) * k
    shared.uFogD.value = this.fogDensity
    shared.uBake.value = dark * (1 - this.alarm * 0.45)
    shared.uAlarm.value.setRGB(pulse * 0.24, pulse * 0.025, pulse * 0.015)
    shared.uSky.value.copy(this.fogColor).multiplyScalar(2.5).addScalar(0.035)
    shared.uGround.value.copy(this.fogColor).multiplyScalar(1.3).addScalar(0.02)
    const torch = this.mode !== 'menu' && this.state.flashlightOn ? Math.min(1, 0.35 + this.state.get('battery') / 25) : 0
    shared.uFlashColor.value.setRGB(3.5 * torch, 3.2 * torch, 2.7 * torch)
    if (gas > 0.3 && Math.random() < dt * 5) this.fx.gas(eye.x + (Math.random() - 0.5) * 18, 0.6 + Math.random() * 2, eye.z + (Math.random() - 0.5) * 18)
    this.sky.position.set(eye.x, 85, eye.z)
  }

  frame(ms) {
    const raw = ms - (this.last ?? ms)
    this.last = ms
    const dt = Math.min(raw / 1000, MAX_STEP)
    if (this.mode === 'play' || this.mode === 'inventory' || this.mode === 'dead') this.simulate(dt)
    else if (this.mode === 'menu') this.orbit(dt)
    this.weapons.holder.visible = this.mode !== 'menu' && this.mode !== 'dead'
    this.input.endFrame()
    this.atmosphere(dt)
    const eye = this.mode === 'menu' ? this.camera.position : this.player.eye
    this.world.update(eye.x, eye.z)
    this.loot.update()
    if (this.mode !== 'pause') this.fx.update(dt, eye, this.build.lights([]))
    const gen = this.build.powered ? this.build.generator : null
    this.audio.listen(eye, this.player.dir, this.mode === 'pause' || this.mode === 'menu' ? null : gen, this.mode === 'play' ? this.robots.nearest(4) : [])
    this.renderer.render(this.scene, this.camera)
    if (this.mode === 'play') this.resolution.sample(raw)
  }
}
