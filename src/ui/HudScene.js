import { Scene } from 'phaser'
import { ITEMS } from '../data/items.js'
import { SLOTS } from '../core/InventoryManager.js'
import { CELL, SIZE, toCell } from '../world/grid.js'
import { C, label, plate } from './theme.js'

const STATS = [
  ['health', 'HP', 0xd9483c],
  ['hunger', 'LAPAR', 0xd99a4a],
  ['thirst', 'HAUS', 0x4aa3e0],
  ['battery', 'BATERAI', 0x9ad04a],
  ['oxygen', 'OKSIGEN', 0x5fd6b4],
]
const MAP_CELLS = 46
const MAP_PX = 4
const TOAST_LIFE = 5.5
const TONE = { info: C.info, good: C.good, bad: C.bad }

export class HudScene extends Scene {
  constructor(g) {
    super('hud')
    this.g = g
    this.toasts = []
  }

  create() {
    const { g } = this
    const S = (this.S = this.registry.get('S'))
    this.W = this.scale.width
    this.H = this.scale.height
    this.root = this.add.container(0, 0)
    this.pain = this.add.image(0, 0, this.vignette()).setOrigin(0).setDisplaySize(this.W, this.H).setAlpha(0)
    this.live = this.add.graphics()
    this.bars = this.add.graphics()
    this.barTexts = STATS.map(([, name]) => label(this, 0, 0, name, 11 * S, '#ffffff', { stroke: '#10141a', strokeThickness: 2 * S }))
    this.slots = this.add.container(0, 0)
    this.createMap()

    this.timer = label(this, this.W / 2, 18 * S, '', 19 * S, C.text, { align: 'center' }).setOrigin(0.5, 0)
    this.phase = label(this, this.W / 2, 42 * S, '', 13 * S, C.dim).setOrigin(0.5, 0)
    this.goalHead = label(this, 24 * S, 20 * S, 'TUJUAN', 12 * S, C.amberText)
    this.goal = label(this, 24 * S, 36 * S, '', 15 * S, C.text, { wordWrap: { width: 330 * S } })
    this.ammo = label(this, this.W - 26 * S, this.H - 58 * S, '', 34 * S).setOrigin(1, 0.5)
    this.itemName = label(this, this.W - 26 * S, this.H - 28 * S, '', 14 * S, C.dim).setOrigin(1, 0.5)
    this.prompt = label(this, this.W / 2, this.H / 2 + 46 * S, '', 16 * S, C.text, { align: 'center', stroke: '#000000', strokeThickness: 3 * S }).setOrigin(0.5)
    this.toastTexts = Array.from({ length: 5 }, () => label(this, 24 * S, 0, '', 15 * S, C.text, { stroke: '#000000', strokeThickness: 3 * S, wordWrap: { width: 460 * S } }))
    this.marker = { t: 0, kind: 'hit' }

    const off = [
      ...STATS.map(([stat]) => g.bus.on(`${stat}_changed`, () => (this.barsDirty = true))),
      g.bus.on('flashlight_changed', () => (this.barsDirty = true)),
      g.bus.on('inventory_changed', () => (this.slotsDirty = true)),
      g.bus.on('hotbar_changed', () => (this.slotsDirty = true)),
      g.bus.on('toast', (t) => this.push(t)),
      g.bus.on('hit_marker', (kind) => (this.marker = { t: 0.18, kind })),
      g.bus.on('mode_changed', (mode) => this.showFor(mode)),
    ]
    this.events.once('shutdown', () => off.forEach((fn) => fn()))
    this.barsDirty = this.slotsDirty = true
    this.showFor(g.mode)
  }

  showFor(mode) {
    this.cameras.main.setVisible(mode === 'play')
    this.barsDirty = this.slotsDirty = true
  }

  push(t) {
    this.toasts.unshift({ ...t, age: 0 })
    this.toasts.length = Math.min(this.toasts.length, 5)
    this.toastsDirty = true
  }

  vignette() {
    if (!this.textures.exists('pain')) {
      const tex = this.textures.createCanvas('pain', 160, 90)
      const ctx = tex.getContext()
      const grad = ctx.createRadialGradient(80, 45, 28, 80, 45, 92)
      grad.addColorStop(0, 'rgba(150,10,0,0)')
      grad.addColorStop(1, 'rgba(170,14,4,0.85)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 160, 90)
      tex.refresh()
    }
    return 'pain'
  }

  createMap() {
    const { S } = this
    const R = (this.R = 82 * S)
    const x = this.W - R - 22 * S
    const y = R + 22 * S
    this.mapAt = { x, y }
    if (this.textures.exists('minimap')) this.textures.remove('minimap')
    this.mapTex = this.textures.createCanvas('minimap', MAP_CELLS * MAP_PX, MAP_CELLS * MAP_PX)
    this.mapScale = (R * 2) / (34 * CELL)
    this.add.graphics().fillStyle(0x07090b, 0.82).fillCircle(x, y, R)
    this.mapImage = this.add.image(0, 0, 'minimap').setOrigin(0).setScale((this.mapScale * CELL) / MAP_PX)
    this.blips = this.add.graphics()
    this.mapBox = this.add.container(x, y, [this.mapImage, this.blips])
    const mask = this.make.graphics({ add: false })
    mask.fillStyle(0xffffff).fillCircle(x, y, R - 2 * S)
    this.mapBox.setMask(mask.createGeometryMask())
    this.rim = this.add.graphics()
    this.place = label(this, x, y + R + 26 * S, '', 13 * S, C.dim).setOrigin(0.5, 0)
    this.mapCell = null
  }

  // repainted only when the player enters another cell
  paintMap(gx, gz) {
    const { world, build } = this.g
    const ctx = this.mapTex.getContext()
    const x0 = gx - (MAP_CELLS >> 1)
    const z0 = gz - (MAP_CELLS >> 1)
    this.mapOrigin = { x: x0 * CELL, z: z0 * CELL }
    ctx.fillStyle = '#07090b'
    ctx.fillRect(0, 0, MAP_CELLS * MAP_PX, MAP_CELLS * MAP_PX)
    for (let j = 0; j < MAP_CELLS; j++) {
      for (let i = 0; i < MAP_CELLS; i++) {
        const x = x0 + i
        const z = z0 + j
        if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) continue
        const h = world.height(x, z)
        ctx.fillStyle = h === 0 ? (world.gasAt((x + 0.5) * CELL, (z + 0.5) * CELL) ? '#26371b' : world.roofed(x, z) ? '#23282c' : '#1a1f23') : h < 1.3 ? '#343b40' : h < 5 ? '#5a646b' : '#7d8890'
        ctx.fillRect(i * MAP_PX, j * MAP_PX, MAP_PX, MAP_PX)
      }
    }
    for (const p of build.pieces.values()) {
      const px = ((p.x - this.mapOrigin.x) / CELL) * MAP_PX
      const pz = ((p.z - this.mapOrigin.z) / CELL) * MAP_PX
      const edge = p.type === 'wall' || p.type === 'window' || p.type === 'door' || p.type === 'fence'
      ctx.fillStyle = p.type === 'floor' ? '#3a4247' : p.type === 'fence' ? '#8a7a3a' : edge ? '#e0d8c4' : '#ffa53a'
      const [w, d] = p.type === 'floor' ? [MAP_PX, MAP_PX] : edge ? (p.side ? [MAP_PX, 1.2] : [1.2, MAP_PX]) : [2.4, 2.4]
      ctx.fillRect(px - w / 2, pz - d / 2, w, d)
    }
    this.mapTex.refresh()
  }

  updateMap() {
    const { g, S, R } = this
    const p = g.player.body.position
    const key = `${toCell(p.x)}:${toCell(p.z)}:${g.build.pieces.size}:${g.world.region.epoch}:${g.world.region.seed}`
    if (key !== this.mapCell) {
      this.mapCell = key
      this.paintMap(toCell(p.x), toCell(p.z))
      this.place.setText(g.world.name(p.x, p.z).toUpperCase())
    }
    const k = this.mapScale
    this.mapImage.setPosition((this.mapOrigin.x - p.x) * k, (this.mapOrigin.z - p.z) * k)
    this.mapBox.setRotation(g.player.yaw)
    const b = this.blips.clear()
    const spot = (x, z, color, r) => b.fillStyle(color, 1).fillCircle((x - p.x) * k, (z - p.z) * k, r * S)
    for (const key2 of g.loot.marked) {
      const o = g.loot.active.get(key2)
      if (o) spot(o.x, o.z, 0xffc24a, 2.4)
    }
    for (const bag of g.loot.bags) spot(bag.x, bag.z, 0x58c8ff, 3.4)
    for (const e of g.robots.list) if (e.state === 'chase' || e.raid || e.distance < 20) spot(e.pos.x, e.pos.z, 0xff4a36, e.type === 'drone' ? 2.6 : 3.6)

    const { x, y } = this.mapAt
    const rim = this.rim.clear()
    rim.lineStyle(2 * S, C.edge, 1).strokeCircle(x, y, R)
    rim.fillStyle(0xffffff, 1).fillTriangle(x, y - 7 * S, x - 5 * S, y + 6 * S, x + 5 * S, y + 6 * S)
    const home = g.build.generator ?? { x: (SIZE * CELL) / 2, z: (SIZE * CELL) / 2 }
    const [dx, dz] = [home.x - p.x, home.z - p.z]
    if (Math.hypot(dx, dz) * k > R - 6 * S) {
      const a = Math.atan2(dz, dx) + g.player.yaw
      rim.fillStyle(C.amber, 1).fillCircle(x + Math.cos(a) * R, y + Math.sin(a) * R, 5 * S)
    } else rim.lineStyle(1, C.amber, 0.7).strokeCircle(x + (Math.cos(g.player.yaw) * dx - Math.sin(g.player.yaw) * dz) * k, y + (Math.sin(g.player.yaw) * dx + Math.cos(g.player.yaw) * dz) * k, 5 * S)

    const w = 110 * S
    const level = g.noiseLevel / 100
    rim.fillStyle(0x000000, 0.55).fillRect(x - w / 2, y + R + 10 * S, w, 6 * S)
    rim.fillStyle(level > 0.6 ? 0xff5a3a : level > 0.3 ? 0xffb03a : 0x7fb0c0, 1).fillRect(x - w / 2, y + R + 10 * S, w * level, 6 * S)
  }

  drawBars() {
    const { g, S } = this
    const held = g.inventory.held
    const show = {
      health: true, hunger: true, thirst: true,
      battery: g.state.flashlightOn || held === 'welder' || held === 'scanner',
      oxygen: g.player.masked || (g.player.gas > 0.15 && g.inventory.has('mask')),
    }
    const b = this.bars.clear()
    const order = ['health', 'hunger', 'thirst', 'battery', 'oxygen'].filter((s) => show[s])
    this.barTexts.forEach((t) => t.setVisible(false))
    order.forEach((stat, i) => {
      const at = STATS.findIndex(([s]) => s === stat)
      const [, , color] = STATS[at]
      const main = stat === 'health'
      const w = (main ? 250 : 190) * S
      const h = (main ? 21 : 17) * S
      const x = 24 * S
      const y = this.H - 44 * S - (i ? 6 * S + i * 21 * S : 0)
      const value = g.state.get(stat) / 100
      plate(b, x, y, w, h, 5 * S, 0x05070a, 0.7)
      if (value > 0.01) b.fillStyle(value < 0.25 && !main ? 0xd9483c : color, 1).fillRect(x + 2 * S, y + 2 * S, (w - 4 * S) * value, h - 4 * S)
      this.barTexts[at].setPosition(x + 7 * S, y + h / 2).setOrigin(0, 0.5).setVisible(true)
    })
    this.barKey = order.length
  }

  drawSlots() {
    const { g, S } = this
    this.slots.removeAll(true)
    const size = 50 * S
    const gap = 5 * S
    const x0 = (this.W - SLOTS * size - (SLOTS - 1) * gap) / 2
    const y = this.H - size - 20 * S
    const box = this.add.graphics()
    this.slots.add(box)
    for (let i = 0; i < SLOTS; i++) {
      const x = x0 + i * (size + gap)
      const id = g.inventory.hotbar[i]
      const have = id ? g.inventory.count(id) : 0
      const on = i === g.inventory.selected
      plate(box, x, y, size, size, 8 * S, on ? 0x2a2218 : C.panel, 0.78, on ? C.amber : C.edge, on ? 2 * S : 1)
      if (id) this.slots.add(this.add.image(x + size / 2, y + size / 2, `icon_${id}`).setDisplaySize(size * 0.72, size * 0.72).setAlpha(have ? 1 : 0.22))
      this.slots.add(label(this, x + 5 * S, y + 2 * S, String((i + 1) % 10), 11 * S, on ? C.amberText : C.dim))
      if (have > 1) this.slots.add(label(this, x + size - 5 * S, y + size - 3 * S, String(have), 12 * S).setOrigin(1, 1))
    }
  }

  drawToasts() {
    let y = 92 * this.S
    this.toastTexts.forEach((text, i) => {
      const t = this.toasts[i]
      text.setVisible(!!t)
      if (!t) return
      if (text.text !== t.text) text.setText(t.text)
      text.setColor(TONE[t.tone]).setPosition(24 * this.S, y).setAlpha(Math.min(1, (TOAST_LIFE - t.age) * 1.2))
      y += text.height + 3 * this.S
    })
  }

  crosshair(dt) {
    const { g, S, live } = this
    const [x, y] = [this.W / 2, this.H / 2]
    live.clear()
    const { gun, aiming, bloom } = g.weapons
    if (gun && !aiming) {
      const r = (6 + (gun.spread + bloom) * 420) * S
      live.lineStyle(2 * S, 0xffffff, 0.8)
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) live.lineBetween(x + a * r, y + b * r, x + a * (r + 7 * S), y + b * (r + 7 * S))
    }
    live.fillStyle(0xffffff, 0.85).fillCircle(x, y, 1.6 * S)
    if (this.marker.t > 0) {
      this.marker.t -= dt
      live.lineStyle(2.4 * S, this.marker.kind === 'blocked' ? 0x9fb4c0 : 0xff5a3a, 1)
      for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) live.lineBetween(x + a * 7 * S, y + b * 7 * S, x + a * 14 * S, y + b * 14 * S)
    }
    const { ratio, progress } = g.interaction
    if (progress > 0 && ratio > 0) {
      const w = 150 * S
      live.fillStyle(0x000000, 0.6).fillRect(x - w / 2, y + 64 * S, w, 7 * S)
      live.fillStyle(C.amber, 1).fillRect(x - w / 2, y + 64 * S, w * ratio, 7 * S)
    }
    if (g.weapons.reloading > 0 && gun) live.fillStyle(0xffffff, 0.8).fillRect(x - 40 * S, y + 28 * S, 80 * S * (1 - g.weapons.reloading / gun.reload), 3 * S)
  }

  set(text, value, color) {
    if (text.text !== value) text.setText(value)
    if (color && text.style.color !== color) text.setColor(color)
  }

  update(_, ms) {
    const { g } = this
    if (g.mode !== 'play') return
    const dt = ms / 1000
    const gasBar = g.player.masked
    if (this.lastGas !== gasBar || this.lastHeld !== g.inventory.held) {
      this.lastGas = gasBar
      this.lastHeld = g.inventory.held
      this.barsDirty = true
    }
    if (this.barsDirty) this.drawBars()
    if (this.slotsDirty) this.drawSlots()
    this.barsDirty = this.slotsDirty = false
    this.updateMap()
    this.crosshair(dt)
    this.pain.setAlpha(Math.max(g.player.pain ?? 0, g.state.get('health') < 25 ? 0.35 + Math.sin(g.time * 5) * 0.12 : 0))

    const { cycle, weapons, inventory } = g
    const clock = `${String(Math.floor(Math.max(0, cycle.left) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, cycle.left) % 60)).padStart(2, '0')}`
    const status = {
      calm: [clock, 'menuju City Shift', C.text],
      warning: [clock, 'CITY SHIFT, menjauh dari koridor luar', C.bad],
      settle: [clock, 'patroli mendekati markas', C.bad],
      wave: [`GELOMBANG ${cycle.wave}`, `${g.robots.raiders + cycle.queue.length} robot tersisa`, C.bad],
    }[cycle.phase]
    this.set(this.timer, status[0], status[2])
    this.set(this.phase, g.player.safe ? `${status[1]}  |  zona aman` : status[1])
    this.set(this.goal, g.objectives.text)

    const held = inventory.held
    const { gun } = weapons
    this.set(this.itemName, held ? ITEMS[held].name : '')
    const mag = weapons.mags[held] ?? 0
    this.set(this.ammo, gun ? `${mag} / ${inventory.count(gun.ammo)}` : held && ITEMS[held].type === 'bangunan' ? `x${inventory.count(held)}` : '', gun && mag === 0 ? C.bad : C.text)
    const plan = g.build.plan
    this.set(this.prompt, g.interaction.prompt ?? (plan ? plan.problem ?? 'Klik: pasang   R: putar' : ''), g.interaction.locked || plan?.problem ? C.bad : C.text)

    for (const t of this.toasts) t.age += dt
    const alive = this.toasts.filter((t) => t.age < TOAST_LIFE)
    if (this.toasts.length || this.toastsDirty) {
      this.toasts = alive
      this.drawToasts()
      this.toastsDirty = false
    }
  }
}
