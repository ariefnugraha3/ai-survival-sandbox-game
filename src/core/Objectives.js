import { INTRO, NOTES } from '../data/story.js'
import { landmarks, stations } from '../world/city.js'

const PLACES = [...landmarks, ...stations].map((l) => ({ id: l.id ?? l.name, name: l.name, x: l.x, z: l.z, r: Math.hypot(l.w, l.d) / 2 + 14 }))
const seen = (id) => (g) => g.objectives.seen.has(id)
const place = (type) => (g) => [...g.build.pieces.values()].some((p) => p.type === type)

// text, done, place to go
const STEPS = [
  ['Kumpulkan 3 Scrap Metal (tahan E di tumpukan rongsokan)', (g) => g.inventory.count('scrap') >= 3 || g.inventory.has('crowbar')],
  ['Rakit Linggis Baja (Tab)', (g) => g.inventory.has('crowbar')],
  ['Keluar gerbang posko, cari Copper Wire dan Battery Cell', (g) => (g.inventory.count('copper') >= 3 && g.inventory.has('battery')) || !!g.build.generator],
  ['Rakit dan pasang Generator Utama di Posko Monas', (g) => !!g.build.generator],
  ['Cari Steam Valve di Zona Turbin, mulai dari Museum Nasional ke barat, lalu pasang Workbench', place('workbench'), 'museum'],
  ['Rakit Pistol dan pelurunya di Workbench', (g) => ['pistol', 'smg', 'rifle', 'shotgun', 'rpg'].some((w) => g.inventory.has(w))],
  ['Pagari generator dengan dinding dan pintu, lalu bertahan dari satu gelombang', (g) => g.cycle.wave >= 1 && g.cycle.phase === 'calm'],
  ['Rakit AutoTurret untuk menjaga posko', place('turret')],
  ['Datangi Istana Merdeka, cari tahu siapa yang mengunci kota', seen('istana'), 'istana'],
  ['Lacak ruang kendali di Balai Kota', seen('balaikota'), 'balaikota'],
  ['Telusuri inti cadangan ke Gedung DPR/MPR di Senayan', seen('dpr'), 'dpr'],
  ['Inti kota tidak bisa dimatikan. Bertahan selama mungkin dan jelajahi Jakarta Pusat', () => false],
]

export class Objectives {
  constructor(g) {
    this.g = g
    this.step = 0
    this.seen = new Set()
    this.radio = []
    this.look = 0
  }

  reset(saved) {
    this.step = Math.min(saved?.step ?? 0, STEPS.length - 1)
    this.seen = new Set(saved?.seen ?? ['monas'])
    this.radio = saved ? [] : [...INTRO]
    this.look = saved ? 1 : 3
  }

  serialize() {
    return { step: this.step, seen: [...this.seen] }
  }

  get text() {
    return STEPS[this.step][0]
  }

  get target() {
    const id = STEPS[this.step][2]
    return id ? PLACES.find((p) => p.id === id) : null
  }

  update(dt) {
    this.look -= dt
    if (this.look < 0) {
      this.look = 0.5
      if (this.radio.length) {
        this.g.toast(this.radio.shift(), 'info', 11)
        this.look = 9
      } else this.discover()
    }
    if (!STEPS[this.step][1](this.g)) return
    this.step++
    this.g.audio.ui('craft')
  }

  discover() {
    const { x, z } = this.g.player.body.position
    const found = PLACES.find((p) => !this.seen.has(p.id) && Math.hypot(p.x - x, p.z - z) < p.r)
    if (!found) return
    this.seen.add(found.id)
    if (NOTES[found.id]) this.g.toast(NOTES[found.id], 'info', 11)
    this.g.toast(found.name, 'good', 11)
    this.g.audio.ui('craft')
  }
}
