import { Scene } from 'phaser'
import { ITEMS } from '../data/items.js'
import { SLOTS } from '../core/InventoryManager.js'
import { CELL, SIZE, toCell } from '../world/grid.js'
import { C, label, plate } from './theme.js'

const STATS = [
  ['health', 'HP', 0x5fa64a],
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
    const ink = (px = 3) => ({ stroke: '#0a0c0e', strokeThickness: px * S })
    this.barTexts = STATS.map(([, name]) => label(this, 0, 0, name, 12 * S, '#ffffff', ink(2.5)))
    this.slots = this.add.container(0, 0)
    this.createMap()
    this.bars = this.add.graphics()

    this.timer = label(this, this.W / 2, 18 * S, '', 21 * S, C.text, { align: 'center', ...ink(4) }).setOrigin(0.5, 0)
    this.phase = label(this, this.W / 2, 45 * S, '', 13 * S, C.text, ink()).setOrigin(0.5, 0)
    this.goalHead = label(this, 24 * S, 20 * S, 'TUJUAN', 12 * S, C.amberText, ink())
    this.goal = label(this, 24 * S, 36 * S, '', 15 * S, C.text, { ...ink(), wordWrap: { width: 330 * S } })
    this.ammo = label(this, this.W - 26 * S, this.H - 58 * S, '', 34 * S, C.text, ink(4)).setOrigin(1, 0.5)
    this.itemName = label(this, this.W - 26 * S, this.H - 28 * S, '', 14 * S, C.text, ink()).setOrigin(1, 0.5)
    this.hour = label(this, this.W - 26 * S, 18 * S, '', 30 * S, C.text, ink(4)).setOrigin(1, 0)
    this.place = label(this, this.W - 26 * S, 54 * S, '', 13 * S, C.text, ink()).setOrigin(1, 0)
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
    const x = R + 30 * S
    const y = this.H - R - 34 * S
    this.mapAt = { x, y }
    if (this.textures.exists('minimap')) this.textures.remove('minimap')
    this.mapTex = this.textures.createCanvas('minimap', MAP_CELLS * MAP_PX, MAP_CELLS * MAP_PX)
    this.mapScale = (R * 2) / (34 * CELL)
    this.add.graphics().fillStyle(0x07090b, 0.82).fillCircle(x, y, R + 9 * S)
    this.mapImage = this.add.image(0, 0, 'minimap').setOrigin(0).setScale((this.mapScale * CELL) / MAP_PX)
    this.blips = this.add.graphics()
    this.mapBox = this.add.container(x, y, [this.mapImage, this.blips])
    const mask = this.make.graphics({ add: false })
    mask.fillStyle(0xffffff).fillCircle(x, y, R - 2 * S)
    this.mapBox.setMask(mask.createGeometryMask())
    this.rim = this.add.graphics()
    this.mapCell = null
  }

  // repainted only when the player enters another cell
  paintMap(gx, gz) {
    const { world, build } = this.g
    const ctx = this.mapTex.getContext()
    const x0 = gx - (MAP_CELLS >> 1)
    const z0 = gz - (MAP_CELLS >> 1)
    this.mapOrigin = { x: x0 * CELL, z: z0 * CELL }
    ctx.fillStyle = '#101417'
    ctx.fillRect(0, 0, MAP_CELLS * MAP_PX, MAP_CELLS * MAP_PX)
    for (let j = 0; j < MAP_CELLS; j++) {
      for (let i = 0; i < MAP_CELLS; i++) {
        const x = x0 + i
        const z = z0 + j
        if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) continue
        const h = world.height(x, z)
        ctx.fillStyle = h === 0 ? (world.gasAt((x + 0.5) * CELL, (z + 0.5) * CELL) ? '#33471f' : world.roofed(x, z) ? '#2b3034' : world.groundAt((x + 0.5) * CELL, (z + 0.5) * CELL) < 0 ? '#6d7276' : '#3a4044') : h < 1.3 ? '#4a5156' : h < 5 ? '#23282c' : '#15191c'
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
    rim.lineStyle(1.5 * S, 0x000000, 0.6).strokeCircle(x, y, R)
    rim.fillStyle(0xffffff, 1).fillTriangle(x, y - 7 * S, x - 5 * S, y + 6 * S, x + 5 * S, y + 6 * S)
    const home = g.build.generator ?? { x: (SIZE * CELL) / 2, z: (SIZE * CELL) / 2 }
    const [dx, dz] = [home.x - p.x, home.z - p.z]
    if (Math.hypot(dx, dz) * k > R - 6 * S) {
      const a = Math.atan2(dz, dx) + g.player.yaw
      rim.fillStyle(C.amber, 1).fillCircle(x + Math.cos(a) * R, y + Math.sin(a) * R, 5 * S)
    } else rim.lineStyle(1, C.amber, 0.7).strokeCircle(x + (Math.cos(g.player.yaw) * dx - Math.sin(g.player.yaw) * dz) * k, y + (Math.sin(g.player.yaw) * dx + Math.cos(g.player.yaw) * dz) * k, 5 * S)

    const w = 110 * S
    const level = g.noiseLevel / 100
    rim.fillStyle(0x000000, 0.55).fillRect(x - w / 2, y + R + 15 * S, w, 5 * S)
    rim.fillStyle(level > 0.6 ? 0xff5a3a : level > 0.3 ? 0xffb03a : 0x7fb0c0, 1).fillRect(x - w / 2, y + R + 15 * S, w * level, 5 * S)
  }

  // the vital signs run around the radar, spare gear shows up next to it
  drawBars() {
    const { g, S, R } = this
    const { x, y } = this.mapAt
    const held = g.inventory.held
    const b = this.bars.clear()
    const r = R + 5 * S
    const arcs = { health: [93, 267], thirst: [-87, -3], hunger: [87, 3] }
    this.barTexts.forEach((t) => t.setVisible(false))
    let row = 0
    STATS.forEach(([stat, , color], i) => {
      const value = Math.max(0, Math.min(1, g.state.get(stat) / 100))
      const low = value < 0.25
      const text = this.barTexts[i]
      if (arcs[stat]) {
        const [from, to] = arcs[stat].map((a) => (a * Math.PI) / 180)
        const arc = (end, tone, alpha) => b.lineStyle(7 * S, tone, alpha).beginPath().arc(x, y, r, from, end, end < from).strokePath()
        arc(to, 0x1b2125, 0.95)
        if (value > 0.01) arc(from + (to - from) * value, low ? 0xe0402e : color, 1)
        const at = { health: [x - R * 0.74, y - R * 0.95, 1], thirst: [x + R * 0.8, y - R * 0.86, 0], hunger: [x + R * 0.8, y + R * 0.86, 0] }[stat]
        text.setPosition(at[0], at[1]).setOrigin(at[2], 0.5).setVisible(true).setColor(low ? C.bad : '#ffffff')
        return
      }
      const on = stat === 'battery' ? g.state.flashlightOn || held === 'welder' || held === 'scanner' : g.player.masked || (g.player.gas > 0.15 && g.inventory.has('mask'))
      if (!on) return
      const [bx, by, w, h] = [x + R + 26 * S, y + 8 * S - row++ * 34 * S, 104 * S, 8 * S]
      b.fillStyle(0x000000, 0.6).fillRect(bx - 1.5 * S, by - 1.5 * S, w + 3 * S, h + 3 * S)
      b.fillStyle(low ? 0xe0402e : color, 1).fillRect(bx, by, w * value, h)
      text.setPosition(bx, by - 10 * S).setOrigin(0, 0.5).setVisible(true)
    })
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
    this.set(this.hour, g.daylight.clock)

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
