import { labels, landmarks, stations } from '../world/city.js'
import { WORLD_M } from '../world/grid.js'
import { paintPlan } from '../world/map.js'
import { FONT } from './theme.js'

// metres from top to bottom, the last one shows the whole city
const VIEWS = [0, 1100, WORLD_M * 0.94]
const MAIN = ['monas', 'istana', 'istiqlal', 'katedral', 'balaikota', 'walikota', 'dpr', 'gbk', 'hi', 'museum', 'blokA', 'pasarsenen', 'plazaindo', 'sarinah', 'rscm', 'manggadua', 'roxy']
const rank = (l) => (l.t === 'station' ? 0 : MAIN.indexOf(l.id) < 0 ? 99 : MAIN.indexOf(l.id) + 1)
const SPOTS = [...landmarks, ...stations].sort((a, b) => rank(a) - rank(b))

// paper map on its own canvas, opened over the running game
export class CityMap {
  constructor(g, parent) {
    this.g = g
    this.view = 0
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:none;pointer-events:none;border:2px solid #ffa53a;box-shadow:0 8px 40px #000a'
    parent.append(canvas)
    this.ctx = canvas.getContext('2d', { alpha: false })
    g.bus.on('map_toggled', () => this.turn((this.view + 1) % VIEWS.length))
    g.bus.on('mode_changed', () => this.turn(0))
  }

  turn(view) {
    this.view = view
    this.wait = 0
    this.ctx.canvas.style.display = view ? '' : 'none'
  }

  resize({ S, dpr, W, H }) {
    const { canvas } = this.ctx
    this.S = S
    canvas.height = Math.round(H * 0.8)
    canvas.width = Math.round(Math.min(W * 0.8, H * 1.1))
    canvas.style.width = `${canvas.width / dpr}px`
    canvas.style.height = `${canvas.height / dpr}px`
  }

  text(value, x, y, size, color) {
    const c = this.ctx
    c.font = `${Math.round(size * this.S)}px ${FONT}`
    c.lineWidth = 3 * this.S
    c.strokeStyle = '#0c1013'
    c.strokeText(value, x, y)
    c.fillStyle = color
    c.fillText(value, x, y)
  }

  update(dt) {
    if (!this.view || (this.wait -= dt) > 0) return
    this.wait = 0.12
    const { g, S, ctx: c } = this
    const { width: w, height: h } = c.canvas
    const { x, z } = g.player.body.position
    const k = h / VIEWS[this.view]
    const whole = this.view === VIEWS.length - 1
    const [mx, mz] = whole ? [WORLD_M / 2, WORLD_M / 2] : [x, z]
    const at = (px, pz) => [w / 2 + (px - mx) * k, h / 2 + (pz - mz) * k]
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = '#14181b'
    c.fillRect(0, 0, w, h)
    const [ox, oz] = at(0, 0)
    this.plan ??= paintPlan(2430)
    c.drawImage(this.plan, ox, oz, WORLD_M * k, WORLD_M * k)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    const inside = (px, py) => px > 0 && py > 0 && px < w && py < h
    // the less important of two names that collide is left out
    const taken = []
    const note = (name, px, py, size, color) => {
      const [a, b] = [name.length * size * S * 0.27, size * S * 0.62]
      if (!inside(px, py) || taken.some((t) => Math.abs(t[0] - px) < t[2] + a && Math.abs(t[1] - py) < t[3] + b)) return
      taken.push([px, py, a, b])
      this.text(name, px, py, size, color)
    }
    for (const l of SPOTS) {
      const [px, py] = at(l.x, l.z)
      if (!inside(px, py)) continue
      c.save()
      c.translate(px, py)
      c.rotate(-l.yaw)
      c.fillStyle = l.t === 'station' ? '#ff5a4a' : g.objectives.seen.has(l.id ?? l.name) ? '#ffc266' : '#d9d2c2'
      c.fillRect((-l.w / 2) * k, (-l.d / 2) * k, Math.max(4, l.w * k), Math.max(4, l.d * k))
      c.restore()
      note(l.name, px, py - (Math.max(l.w, l.d) / 2) * k - 8 * S, whole ? 11 : 14, '#f4efe2')
    }
    for (const l of labels) note(l.name, ...at(l.x, l.z), whole ? 10 : 12, '#9fb0b8')
    const dot = (px, pz, color, r) => {
      const [a, b] = at(px, pz)
      c.fillStyle = color
      c.beginPath()
      c.arc(Math.max(8, Math.min(w - 8, a)), Math.max(8, Math.min(h - 8, b)), r * S, 0, 7)
      c.fill()
    }
    for (const bag of g.loot.bags) dot(bag.x, bag.z, '#58c8ff', 5)
    const home = g.build.generator
    if (home) dot(home.x, home.z, '#ffa53a', 6)
    const goal = g.objectives.target
    if (goal) dot(goal.x, goal.z, '#7fe08a', 7)
    c.save()
    c.translate(...at(x, z))
    c.rotate(-g.player.yaw)
    c.scale(S * 1.3, S * 1.3)
    c.fillStyle = '#fff'
    c.strokeStyle = '#000'
    c.lineWidth = 1.5
    c.beginPath()
    c.moveTo(0, -10)
    c.lineTo(-7, 8)
    c.lineTo(0, 4)
    c.lineTo(7, 8)
    c.closePath()
    c.fill()
    c.stroke()
    c.restore()
    c.textAlign = 'left'
    this.text(whole ? 'M tutup' : 'M seluruh kota', 14 * S, h - 16 * S, 13, '#ffb95e')
  }
}
