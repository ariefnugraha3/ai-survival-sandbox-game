import { EventBus } from './EventBus.js'

const MAX = 100
const STATS = ['health', 'battery', 'oxygen', 'hunger', 'thirst']

export class GameState {
  constructor() {
    this.stats = Object.fromEntries(STATS.map((s) => [s, MAX]))
    this.flashlightOn = false
  }

  get(stat) {
    return this.stats[stat]
  }

  set(stat, value) {
    const next = Math.min(MAX, Math.max(0, value))
    if (next === this.stats[stat]) return
    this.stats[stat] = next
    EventBus.emit(`${stat}_changed`, next)
  }

  add(stat, delta) {
    this.set(stat, this.stats[stat] + delta)
  }

  setFlashlight(on) {
    if (on === this.flashlightOn) return
    this.flashlightOn = on
    EventBus.emit('flashlight_changed', on)
  }

  load(stats = {}) {
    for (const s of STATS) this.set(s, stats[s] ?? MAX)
  }
}
