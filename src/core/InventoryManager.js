import { ITEMS } from '../data/items.js'
import { EventBus } from './EventBus.js'

const HOTBAR_TYPES = new Set(['alat', 'senjata', 'konsumsi', 'bangunan'])
export const SLOTS = 10

// unlimited personal storage: id -> count
export class InventoryManager {
  constructor() {
    this.items = new Map()
    this.hotbar = new Array(SLOTS).fill(null)
    this.selected = 0
  }

  count(id) {
    return this.items.get(id) ?? 0
  }

  has(id) {
    return this.count(id) > 0
  }

  add(id, n = 1) {
    if (!ITEMS[id]) throw new Error(`unknown item: ${id}`)
    const fresh = !this.has(id)
    this.items.set(id, this.count(id) + n)
    if (fresh && HOTBAR_TYPES.has(ITEMS[id].type) && !this.hotbar.includes(id)) {
      const slot = this.hotbar.findIndex((s) => !s || !this.has(s))
      if (slot >= 0) this.hotbar[slot] = id
    }
    EventBus.emit('inventory_changed', id)
  }

  remove(id, n = 1) {
    if (this.count(id) < n) return false
    this.items.set(id, this.count(id) - n)
    if (!this.has(id)) this.items.delete(id)
    EventBus.emit('inventory_changed', id)
    return true
  }

  affords(cost) {
    return Object.entries(cost).every(([id, n]) => this.count(id) >= n)
  }

  spend(cost) {
    if (!this.affords(cost)) return false
    for (const [id, n] of Object.entries(cost)) this.remove(id, n)
    return true
  }

  craft(recipe) {
    if (!this.spend(recipe.cost)) return false
    this.add(recipe.out, recipe.n)
    return true
  }

  assign(slot, id) {
    const old = this.hotbar.indexOf(id)
    if (old >= 0) this.hotbar[old] = this.hotbar[slot]
    this.hotbar[slot] = id
    EventBus.emit('hotbar_changed')
  }

  select(slot) {
    this.selected = ((slot % SLOTS) + SLOTS) % SLOTS
    EventBus.emit('hotbar_changed')
  }

  get held() {
    const id = this.hotbar[this.selected]
    return id && this.has(id) ? id : null
  }

  serialize() {
    return { items: [...this.items], hotbar: this.hotbar, selected: this.selected }
  }

  load(data) {
    this.items = new Map(data?.items ?? [])
    this.hotbar = data?.hotbar ?? new Array(SLOTS).fill(null)
    this.selected = data?.selected ?? 0
    EventBus.emit('inventory_changed')
  }
}
