import { Scene } from 'phaser'
import { QUALITY_NAMES } from '../core/Quality.js'
import { SLOTS } from '../core/InventoryManager.js'
import { SaveLoad, Settings } from '../core/SaveLoad.js'
import { ITEMS } from '../data/items.js'
import { RECIPES } from '../data/recipes.js'
import { C, button, label, plate } from './theme.js'

const TYPE_ORDER = ['alat', 'senjata', 'amunisi', 'konsumsi', 'bahan', 'bangunan', 'pasif']
const cycleOf = (list, now) => list[(list.indexOf(now) + 1) % list.length]

// main menu, pause, inventory and death screens; rebuilt whenever something changes
export class MenuScene extends Scene {
  constructor(g) {
    super('menu')
    this.g = g
    this.tab = 'Alat'
    this.picked = null
    this.confirmNew = false
  }

  create() {
    this.S = this.registry.get('S')
    this.root = this.add.container(0, 0)
    const { bus } = this.g
    const off = [
      bus.on('mode_changed', () => {
        this.confirmNew = false
        this.dirty = true
      }),
      bus.on('inventory_changed', () => (this.dirty = true)),
      bus.on('hotbar_changed', () => (this.dirty = true)),
      bus.on('inventory_digit', (slot) => this.assign(slot)),
    ]
    this.events.once('shutdown', () => off.forEach((fn) => fn()))
    this.dirty = true
  }

  update() {
    if (!this.dirty) return
    this.dirty = false
    this.root.removeAll(true)
    const { mode } = this.g
    this.game.canvas.parentElement.style.pointerEvents = mode === 'play' ? 'none' : 'auto'
    if (mode === 'play') return
    const W = (this.W = this.scale.width)
    const H = (this.H = this.scale.height)
    const shade = { menu: 0.28, pause: 0.62, inventory: 0.5, dead: 0.6 }[mode]
    this.root.add(this.add.graphics().fillStyle(mode === 'dead' ? 0x1a0504 : 0x040608, shade).fillRect(0, 0, W, H))
    if (mode === 'menu') this.mainMenu()
    else if (mode === 'pause') this.pause()
    else if (mode === 'dead') this.death()
    else this.inventory()
  }

  put(...items) {
    this.root.add(items)
    return items[0]
  }

  again(fn) {
    return () => {
      this.g.audio.ui('click')
      fn()
      this.dirty = true
    }
  }

  settings(x, y, w, h, gap) {
    const v = Settings.values
    const rows = [
      [`Kualitas grafis: ${v.quality}${v.quality === 'auto' ? ` (${this.g.quality.name})` : ''}`, () => {
        Settings.set('quality', cycleOf(QUALITY_NAMES, v.quality))
        Settings.set('learned', null)
        this.reload = true
      }],
      [`Volume: ${Math.round(v.volume * 100)}%`, () => {
        Settings.set('volume', cycleOf([0, 0.25, 0.5, 0.7, 1], v.volume))
        this.g.audio.setVolume(Settings.values.volume)
      }],
      [`Sensitivitas mouse: ${v.sensitivity.toFixed(2)}`, () => Settings.set('sensitivity', cycleOf([0.5, 0.75, 1, 1.25, 1.5, 2], v.sensitivity))],
    ]
    rows.forEach(([text, fn], i) => this.put(button(this, x, y + i * (h + gap), w, h, text, this.again(fn), { size: h * 0.38 })))
    if (this.reload) {
      this.put(button(this, x, y + rows.length * (h + gap), w, h, 'Terapkan kualitas (muat ulang)', () => {
        this.g.save()
        location.reload()
      }, { size: h * 0.38, active: true }))
    }
  }

  mainMenu() {
    const { S, H, g } = this
    const x = 70 * S
    const y = H / 2 - 190 * S
    this.put(label(this, x, y, 'SCRAP-TECH RUIN', 68 * S, C.text, { fontStyle: 'bold' }))
    this.put(label(this, x + 3 * S, y + 78 * S, 'Jakarta Pusat dikunci sistemnya sendiri. Bertahanlah dari Posko Monas', 18 * S, C.amberText))
    const saved = SaveLoad.load()
    const [w, h, gap] = [330 * S, 48 * S, 10 * S]
    let at = y + 126 * S
    const row = (text, fn, options) => {
      this.put(button(this, x, at, w, h, text, fn, options))
      at += h + gap
    }
    if (saved) row(`Lanjutkan (gelombang ${saved.cycle?.wave ?? 0})`, () => g.play(), { active: true })
    if (saved && this.confirmNew) row('Yakin? Simpanan lama akan dihapus', () => g.play(true), { active: true, size: h * 0.36 })
    else row('Permainan baru', saved ? this.again(() => (this.confirmNew = true)) : () => g.play(true), { active: !saved })
    this.settings(x, at + 12 * S, w, 36 * S, 7 * S)
    this.put(label(this, x, H - 36 * S, 'WASD gerak   Shift lari   Spasi lompat   E bongkar   F senter   R isi ulang/putar   Tab inventaris   M peta   1-0 slot   Esc jeda', 14 * S, C.dim))
  }

  pause() {
    const { S, W, H, g } = this
    const [w, h] = [340 * S, 48 * S]
    const x = (W - w) / 2
    const y = H / 2 - 200 * S
    this.put(label(this, W / 2, y - 20 * S, 'JEDA', 44 * S, C.text, { fontStyle: 'bold' }).setOrigin(0.5, 1))
    this.put(button(this, x, y, w, h, 'Lanjut main', () => g.play(), { active: true }))
    this.put(button(this, x, y + 58 * S, w, h, 'Simpan & keluar ke menu', () => g.quitToMenu()))
    this.settings(x, y + 130 * S, w, 38 * S, 8 * S)
    this.put(label(this, W / 2, H - 36 * S, 'WASD gerak   Shift lari   E bongkar   F senter   R isi ulang/putar   Tab inventaris   M peta   1-0 slot', 14 * S, C.dim).setOrigin(0.5))
  }

  death() {
    const { S, W, H, g } = this
    this.put(label(this, W / 2, H / 2 - 90 * S, 'SINYAL MANUSIA HILANG', 48 * S, C.bad, { fontStyle: 'bold' }).setOrigin(0.5))
    this.put(label(this, W / 2, H / 2 - 40 * S, `Penyebab: ${g.deathCause}.  Gelombang ${g.cycle.wave}, ${g.stats.kills} robot dihancurkan`, 18 * S).setOrigin(0.5))
    this.put(label(this, W / 2, H / 2 - 12 * S, 'Separuh bahanmu tertinggal di tas pada titik biru di mini-map', 15 * S, C.dim).setOrigin(0.5))
    this.put(button(this, W / 2 - 150 * S, H / 2 + 26 * S, 300 * S, 50 * S, 'Bangkit di markas', () => g.respawn(), { active: true }))
  }

  assign(slot) {
    if (!this.picked) return
    this.g.inventory.assign(slot, this.picked)
    this.g.audio.ui('click')
  }

  inventory() {
    const { S, W, H, g } = this
    const w = Math.min(W - 30 * S, 1130 * S)
    const h = Math.min(H - 24 * S, 660 * S)
    const x = (W - w) / 2
    const y = (H - h) / 2
    const pane = this.put(this.add.graphics())
    plate(pane, x, y, w, h, 18 * S, C.panel, 0.95, C.edge, 1.5 * S)
    const split = x + w * 0.46
    pane.lineStyle(1, C.edge, 1).lineBetween(split, y + 18 * S, split, y + h - 18 * S)
    this.itemsPane(x + 20 * S, y + 18 * S, w * 0.46 - 40 * S, h - 36 * S)
    this.recipesPane(split + 20 * S, y + 18 * S, w * 0.54 - 40 * S, h - 36 * S, g.build.benchNear(g.player.body.position))
  }

  slot(x, y, size, id, count, active, onClick, tag) {
    const box = plate(this.add.graphics(), x, y, size, size, size * 0.15, active ? 0x2a2218 : C.slot, 1, active ? C.amber : C.edge, active ? 2 : 1)
    this.put(box)
    if (id) this.put(this.add.image(x + size / 2, y + size / 2, `icon_${id}`).setDisplaySize(size * 0.72, size * 0.72).setAlpha(count ? 1 : 0.22))
    if (tag) this.put(label(this, x + size * 0.1, y + size * 0.04, tag, size * 0.22, C.dim))
    if (count > 1) this.put(label(this, x + size * 0.92, y + size * 0.95, String(count), size * 0.25).setOrigin(1, 1))
    const zone = this.add.zone(x, y, size, size).setOrigin(0).setInteractive({ useHandCursor: true })
    zone.on('pointerdown', this.again(onClick))
    this.put(zone)
  }

  itemsPane(x, y, w, h) {
    const { S, g } = this
    const inv = g.inventory
    this.put(label(this, x, y, 'INVENTARIS', 20 * S, C.text, { fontStyle: 'bold' }))
    this.put(label(this, x + w, y + 4 * S, 'tanpa batas', 13 * S, C.dim).setOrigin(1, 0))
    const cols = 7
    const gap = 6 * S
    const size = (w - gap * (cols - 1)) / cols
    const list = [...inv.items.keys()].sort((a, b) => TYPE_ORDER.indexOf(ITEMS[a].type) - TYPE_ORDER.indexOf(ITEMS[b].type))
    list.forEach((id, i) => this.slot(x + (i % cols) * (size + gap), y + 34 * S + Math.floor(i / cols) * (size + gap), size, id, inv.count(id), id === this.picked, () => (this.picked = id)))

    const slot = (w - gap * (SLOTS - 1)) / SLOTS
    const base = y + h - slot
    this.put(label(this, x, base - 24 * S, this.picked ? 'Klik slot atau tekan 1-0 untuk memasang' : 'QUICK SLOT', 13 * S, this.picked ? C.amberText : C.dim))
    inv.hotbar.forEach((id, i) => this.slot(x + i * (slot + gap), base, slot, id, id ? inv.count(id) : 0, i === inv.selected, () => (this.picked ? this.assign(i) : inv.select(i)), String((i + 1) % 10)))

    if (!inv.has(this.picked)) return
    const item = ITEMS[this.picked]
    const top = base - 104 * S
    this.put(label(this, x, top, item.name, 18 * S, C.amberText))
    this.put(label(this, x, top + 24 * S, item.desc ?? 'Senjata api. Klik kiri tembak, klik kanan bidik, R isi ulang.', 14 * S, C.text, { wordWrap: { width: w - (item.use ? 110 * S : 0) } }))
    if (item.use) this.put(button(this, x + w - 96 * S, top, 96 * S, 34 * S, 'Pakai', this.again(() => {
      g.weapons.cool = 0
      g.weapons.consume(this.picked)
    })))
  }

  recipesPane(x, y, w, h, bench) {
    const { S, g } = this
    const names = Object.keys(RECIPES)
    const gap = 6 * S
    const tw = (w - gap * (names.length - 1)) / names.length
    names.forEach((name, i) => this.put(button(this, x + i * (tw + gap), y, tw, 32 * S, name, this.again(() => (this.tab = name)), { active: name === this.tab, size: 15 * S })))
    this.put(label(this, x, y + 40 * S, bench ? 'Workbench terhubung' : 'Resep bertanda workbench hanya bisa dirakit di dekat Workbench', 13 * S, bench ? C.good : C.dim))
    const rows = RECIPES[this.tab]
    const rh = Math.min(52 * S, (h - 62 * S) / rows.length)
    rows.forEach((r, i) => {
      const ry = y + 62 * S + i * rh
      const item = ITEMS[r.out]
      const able = g.inventory.affords(r.cost)
      const near = !r.bench || bench
      const back = plate(this.add.graphics(), x, ry, w, rh - 5 * S, 8 * S, C.slot, able && near ? 1 : 0.5, C.edge, 1)
      this.put(back)
      const mid = ry + (rh - 5 * S) / 2
      this.put(this.add.image(x + 24 * S, mid, `icon_${r.out}`).setDisplaySize(rh * 0.68, rh * 0.68))
      this.put(label(this, x + 48 * S, mid, `${item.name}${r.n > 1 ? ` x${r.n}` : ''}`, 15 * S, able && near ? C.text : C.dim).setOrigin(0, 0.5))
      let cx = x + w * 0.4
      for (const [id, n] of Object.entries(r.cost)) {
        const have = g.inventory.count(id)
        this.put(this.add.image(cx + 9 * S, mid, `icon_${id}`).setDisplaySize(22 * S, 22 * S))
        this.put(label(this, cx + 23 * S, mid, `${Math.min(have, 99)}/${n}`, 13 * S, have >= n ? C.good : C.bad).setOrigin(0, 0.5))
        cx += 58 * S
      }
      const go = () => {
        if (!g.inventory.craft(r)) return
        g.audio.ui('craft')
      }
      this.put(button(this, x + w - 92 * S, ry + 4 * S, 86 * S, rh - 13 * S, near ? 'Rakit' : 'Workbench', go, { enabled: able && near, size: near ? 15 * S : 12 * S }))
    })
  }
}
