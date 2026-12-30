import { CELL, CHUNK, HOME, cellMid } from './grid.js'

const FIRST = 420
const CALM = 330
const WARNING = 30
const WAVE_DELAY = 14
const WAVE_MAX = 200
const LOW = (HOME - 1) * CHUNK
const HIGH = (HOME + 2) * CHUNK

// calm -> warning -> corridors move -> patrol wave -> calm
export class CityShift {
  constructor(g) {
    this.g = g
    this.reset()
  }

  reset(saved) {
    this.phase = saved?.phase ?? 'calm'
    this.left = saved?.left ?? FIRST
    this.wave = saved?.wave ?? 0
    this.queue = []
    this.dark = 0
    this.beep = 0
    if (this.phase === 'wave') {
      this.phase = 'calm'
      this.left = CALM
    }
  }

  serialize() {
    return { phase: this.phase, left: this.left, wave: this.wave }
  }

  // one of the twelve fixed entrances of the home sector
  gate(pick = Math.floor(Math.random() * 12)) {
    const at = LOW + (pick % 3) * CHUNK + 6
    const side = Math.floor(pick / 3)
    const [gx, gz] = [[at, LOW - 1], [at, HIGH + 1], [LOW - 1, at], [HIGH + 1, at]][side]
    return this.g.world.freeNear(cellMid(gx), cellMid(gz), 4)
  }

  update(dt) {
    const { g } = this
    this.left -= dt
    this.dark = Math.max(0, this.dark - dt * 0.3)

    if (this.phase === 'warning') {
      this.beep -= dt
      if (this.beep <= 0) {
        this.beep = 4.4
        g.audio.siren()
      }
      g.player.shake = Math.max(g.player.shake, 0.05 + (1 - this.left / WARNING) * 0.12)
    }
    if (this.phase === 'wave') {
      this.spawnIn -= dt
      if (this.queue.length && this.spawnIn <= 0) {
        this.spawnIn = 0.9
        const { type, gate } = this.queue.shift()
        const at = this.gate(gate)
        g.robots.spawn(type, at.x + (Math.random() - 0.5) * CELL * 0.5, at.z + (Math.random() - 0.5) * CELL * 0.5, true)
      }
      if (!this.queue.length && (g.robots.raiders === 0 || this.left <= 0)) this.finish()
      return
    }
    if (this.left > 0) return
    if (this.phase === 'calm') {
      this.phase = 'warning'
      this.left = WARNING
      this.beep = 0
      g.toast('PERINGATAN: CITY SHIFT 30 DETIK LAGI. Koridor luar akan bergeser', 'bad')
    } else if (this.phase === 'warning') {
      this.phase = 'settle'
      this.left = WAVE_DELAY
      this.dark = 1
      g.shiftCity()
      g.toast('Tata letak kota berubah. Patroli bergerak ke markasmu', 'bad')
    } else this.launch()
  }

  launch() {
    const { g } = this
    this.wave++
    this.phase = 'wave'
    this.left = WAVE_MAX
    this.spawnIn = 0
    const drones = Math.min(12, 2 + Math.floor(this.wave * 0.9))
    const sweepers = Math.min(9, Math.floor((this.wave + 1) * 0.6))
    const gates = Array.from({ length: Math.min(4, 1 + (this.wave >> 1)) }, () => Math.floor(Math.random() * 12))
    const pack = [...Array(drones).fill('drone'), ...Array(sweepers).fill('sweeper')].sort(() => Math.random() - 0.5)
    this.queue = pack.map((type, i) => ({ type, gate: gates[i % gates.length] }))
    g.audio.siren()
    g.toast(`GELOMBANG PATROLI ${this.wave}: ${pack.length} robot`, 'bad')
  }

  finish() {
    const { g } = this
    this.phase = 'calm'
    this.left = CALM
    for (const e of g.robots.list) e.raid = false
    g.inventory.add('scrap', 4 + this.wave * 2)
    g.toast(`Gelombang ${this.wave} berlalu. +${4 + this.wave * 2} Scrap Metal`, 'good')
    g.bus.emit('wave_cleared', this.wave)
    g.save()
  }
}
