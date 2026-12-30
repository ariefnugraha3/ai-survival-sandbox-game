import { Scene } from 'phaser'
import { ITEMS } from '../data/items.js'
import { SLOTS } from '../core/InventoryManager.js'
import { C, label, plate } from './theme.js'

const STATS = [
  ['health', 'HP', 0x5fa64a],
  ['hunger', 'LAPAR', 0xd99a4a],
  ['thirst', 'HAUS', 0x4aa3e0],
  ['battery', 'BATERAI', 0x9ad04a],
  ['oxygen', 'OKSIGEN', 0x5fd6b4],
]
const TOAST_LIFE = 5.5
const TONE = { info: C.info, good: C.good, bad: C.bad }

export class HudScene extends Scene {
  constructor(g, gauges) {
    super('hud')
    this.g = g
    this.gauges = gauges
    this.toasts = []
  }

  create() {
    const { g } = this
    const S = (this.S = this.registry.get('S'))
    this.W = this.scale.width
    this.H = this.scale.height
    const ink = (px = 3) => ({ stroke: '#0a0c0e', strokeThickness: px * S })
    this.barTexts = STATS.map(([, name]) => label(this, 0, 0, name, 12 * S, '#ffffff', ink(2.5)))
    this.slots = this.add.container(0, 0)
    this.placeMap()
    this.bars = this.add.graphics()

    this.goalHead = label(this, 24 * S, 20 * S, 'TUJUAN', 12 * S, C.amberText, ink())
    this.goal = label(this, 24 * S, 36 * S, '', 15 * S, C.text, { ...ink(), wordWrap: { width: 330 * S } })
    this.prompt = label(this, this.W / 2, this.H / 2 + 46 * S, '', 16 * S, C.text, { align: 'center', stroke: '#000000', strokeThickness: 3 * S }).setOrigin(0.5)
    this.toastTexts = Array.from({ length: 5 }, () => label(this, 24 * S, 0, '', 15 * S, C.text, { stroke: '#000000', strokeThickness: 3 * S, wordWrap: { width: 460 * S } }))

    const off = [
      ...STATS.map(([stat]) => g.bus.on(`${stat}_changed`, () => (this.barsDirty = true))),
      g.bus.on('flashlight_changed', () => (this.barsDirty = true)),
      g.bus.on('inventory_changed', () => (this.slotsDirty = true)),
      g.bus.on('hotbar_changed', () => (this.slotsDirty = true)),
      g.bus.on('toast', (t) => this.push(t)),
      g.bus.on('mode_changed', (mode) => this.showFor(mode)),
    ]
    this.events.once('shutdown', () => off.forEach((fn) => fn()))
    this.showFor(g.mode)
  }

  showFor(mode) {
    this.cameras.main.setVisible(mode === 'play')
    this.barsDirty = this.slotsDirty = this.toastsDirty = this.stale = true
    this.barKey = null
  }

  push(t) {
    this.toasts.unshift({ ...t, age: 0 })
    this.toasts.length = Math.min(this.toasts.length, 5)
    this.toastsDirty = true
  }

  placeMap() {
    const { S } = this
    const R = (this.R = 82 * S)
    this.mapAt = { x: R + 30 * S, y: this.H - R - 34 * S }
    this.add.graphics().fillStyle(0x07090b, 0.82).fillCircle(this.mapAt.x, this.mapAt.y, R + 9 * S)
    this.gauges.resize({ S, dpr: this.registry.get('dpr'), at: this.mapAt, R, W: this.W, H: this.H })
  }

  // the vital signs run around the radar, spare gear shows up next to it
  drawBars() {
    const { g, S, R } = this
    const { x, y } = this.mapAt
    const held = g.inventory.held
    // hunger and thirst creep on every frame, only whole percents are worth a redraw
    const key = [...STATS.map(([stat]) => Math.ceil(g.state.get(stat))), g.state.flashlightOn, held === 'welder' || held === 'scanner', g.player.masked, g.player.gas > 0.15 && g.inventory.has('mask'), S].join()
    if (key === this.barKey) return
    this.barKey = key
    this.stale = true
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
        text.setPosition(at[0], at[1]).setOrigin(at[2], 0.5).setVisible(true)
        this.set(text, text.text, low ? C.bad : '#ffffff')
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
    this.stale = true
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
      this.set(text, t.text, TONE[t.tone])
      const alpha = Math.ceil(Math.min(1, (TOAST_LIFE - t.age) * 1.2) * 5) / 5
      if (text.y !== y || text.alpha !== alpha) this.stale = true
      text.setPosition(24 * this.S, y).setAlpha(alpha)
      y += text.height + 3 * this.S
    })
  }

  set(text, value, color) {
    if (text.text !== value) {
      text.setText(value)
      this.stale = true
    }
    if (!color || text.style.color === color) return
    text.setColor(color)
    this.stale = true
  }

  // called before every hud frame, tells whether anything has to be drawn again
  poll(ms) {
    const { g, gauges } = this
    const dt = ms / 1000
    gauges.update(dt)
    const gasBar = g.player.masked
    if (this.lastGas !== gasBar || this.lastHeld !== g.inventory.held) {
      this.lastGas = gasBar
      this.lastHeld = g.inventory.held
      this.barsDirty = true
    }
    if (this.barsDirty) this.drawBars()
    if (this.slotsDirty) this.drawSlots()
    this.barsDirty = this.slotsDirty = false
    const { position: p } = g.player.body
    gauges.clock.set([[g.daylight.clock, 30, 22, C.text], [g.world.name(p.x, p.z).toUpperCase(), 13, 50, C.text]])

    const { cycle, weapons, inventory } = g
    const clock = `${String(Math.floor(Math.max(0, cycle.left) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, cycle.left) % 60)).padStart(2, '0')}`
    const status = {
      calm: [clock, 'menuju City Shift', C.text],
      warning: [clock, 'CITY SHIFT, menjauh dari koridor luar', C.bad],
      settle: [clock, 'patroli mendekati markas', C.bad],
      wave: [`GELOMBANG ${cycle.wave}`, `${g.robots.raiders + cycle.queue.length} robot tersisa`, C.bad],
    }[cycle.phase]
    gauges.timer.set([[status[0], 21, 18, status[2]], [g.player.safe ? `${status[1]}  |  zona aman` : status[1], 13, 41, C.text]])
    this.set(this.goal, g.objectives.text)

    const held = inventory.held
    const { gun } = weapons
    const mag = weapons.mags[held] ?? 0
    const amount = gun ? `${mag} / ${inventory.count(gun.ammo)}` : held && ITEMS[held].type === 'bangunan' ? `x${inventory.count(held)}` : ''
    gauges.ammo.set([[amount, 34, 26, gun && mag === 0 ? C.bad : C.text], [held ? ITEMS[held].name : '', 14, 56, C.text]])
    const plan = g.build.plan
    this.set(this.prompt, g.interaction.prompt ?? (plan ? plan.problem ?? 'Klik: pasang   R: putar' : ''), g.interaction.locked || plan?.problem ? C.bad : C.text)

    for (const t of this.toasts) t.age += dt
    const alive = this.toasts.filter((t) => t.age < TOAST_LIFE)
    if (this.toasts.length || this.toastsDirty) {
      this.toasts = alive
      this.drawToasts()
      this.toastsDirty = false
    }
    const { stale } = this
    this.stale = false
    return stale
  }
}
