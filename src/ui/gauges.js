import { CELL, CENTER_X, CENTER_Z, SIZE, toCell } from '../world/grid.js'
import { CityMap } from './CityMap.js'
import { FONT } from './theme.js'

const MAP_CELLS = 46
const MAP_PX = 4
const AMBER = '#ffa53a'
const GROUND = { water: '#2c5672', road: '#7d8286', rail: '#5b4c40', park: '#3b4d31', path: '#6b665c', yard: '#464c4f' }

const layer = (parent) => {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:absolute;pointer-events:none'
  parent.append(canvas)
  return canvas.getContext('2d')
}
const place = ({ canvas }, dpr, x, y, w, h) => {
  canvas.width = Math.ceil(w)
  canvas.height = Math.ceil(h)
  Object.assign(canvas.style, { left: `${x / dpr}px`, top: `${y / dpr}px`, width: `${canvas.width / dpr}px`, height: `${canvas.height / dpr}px` })
}
const dot = (c, x, y, r) => {
  c.beginPath()
  c.arc(x, y, r, 0, 6.2832)
}

// a few lines of outlined text that change often: [text, size, y, colour]
class Tag {
  constructor(parent) {
    this.ctx = layer(parent)
  }

  // align: 0 centre, 1 right
  resize(S, dpr, x, y, w, h, align) {
    place(this.ctx, dpr, Math.round(x), Math.round(y), w, h)
    Object.assign(this, { S, align, key: null })
  }

  set(lines) {
    const key = lines.map((l) => `${l[0]}~${l[3]}`).join('|')
    if (key === this.key) return
    this.key = key
    const { ctx: c, S, align } = this
    const { width, height } = c.canvas
    c.clearRect(0, 0, width, height)
    c.textAlign = align ? 'right' : 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.strokeStyle = '#0a0c0e'
    const x = align ? width - 4 * S : width / 2
    for (const [text, size, y, color] of lines) {
      c.font = `${Math.round(size * S)}px ${FONT}`
      c.lineWidth = (size > 20 ? 4 : 3) * S
      c.strokeText(text, x, y * S)
      c.fillStyle = color
      c.fillText(text, x, y * S)
    }
  }
}

// radar and crosshair change all the time, on canvases of their own the rest of the hud can stand still
export class Gauges {
  constructor(g, parent) {
    this.g = g
    this.radar = layer(parent)
    this.aim = layer(parent)
    this.timer = new Tag(parent)
    this.clock = new Tag(parent)
    this.ammo = new Tag(parent)
    ;[this.map, this.ground] = [0, 1].map(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = MAP_CELLS * MAP_PX
      return canvas.getContext('2d')
    })
    this.pain = document.createElement('div')
    this.pain.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:none;visibility:hidden;background:radial-gradient(farthest-corner,rgba(150,10,0,0) 30%,rgba(170,14,4,.85))'
    parent.prepend(this.pain)
    this.marker = { t: 0, kind: 'hit' }
    this.city = new CityMap(g, parent)
    g.bus.on('hit_marker', (kind) => (this.marker = { t: 0.18, kind }))
    g.bus.on('mode_changed', () => this.show())
  }

  show() {
    const on = this.g.mode === 'play'
    for (const { canvas } of [this.radar, this.aim, this.timer.ctx, this.clock.ctx, this.ammo.ctx]) canvas.style.display = on ? '' : 'none'
    if (!on) this.hurt(0)
    this.aimKey = null
  }

  // at: centre of the radar, R its radius, all in hud pixels
  resize({ S, dpr, at, R, W, H }) {
    Object.assign(this, { S, R, scale: (R * 2) / (34 * CELL) })
    place(this.radar, dpr, Math.floor(at.x - R - 2), Math.floor(at.y - R - 2), R * 2 + 4, R * 2 + 24 * S)
    this.wide = 130 * S
    place(this.aim, dpr, Math.floor(W / 2 - this.wide), Math.floor(H / 2 - this.wide), this.wide * 2, this.wide * 2)
    this.timer.resize(S, dpr, W / 2 - 230 * S, 12 * S, 460 * S, 54 * S, 0)
    this.clock.resize(S, dpr, W - 322 * S, 12 * S, 300 * S, 66 * S, 1)
    this.ammo.resize(S, dpr, W - 322 * S, H - 84 * S, 300 * S, 70 * S, 1)
    this.city.resize({ S, dpr, W, H })
    this.show()
  }

  paintCells(ctx, i0, j0, i1, j1) {
    const { world } = this.g
    const { x: x0, z: z0 } = this.corner
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const [x, z] = [x0 + i, z0 + j]
        let tone = '#101417'
        let open = false
        if (x >= 0 && z >= 0 && x < SIZE && z < SIZE) {
          const h = world.height(x, z)
          const [mx, mz] = [(x + 0.5) * CELL, (z + 0.5) * CELL]
          tone = h >= 5 ? '#14181b' : h >= 1.3 ? '#22282c' : world.gasAt(mx, mz) ? '#4b5a22' : world.roofed(x, z) ? '#2b3034' : ''
          open = !tone
        }
        ctx.fillStyle = tone
        ctx.fillRect(i * MAP_PX, j * MAP_PX, MAP_PX, MAP_PX)
        if (!open) continue
        // the ground gets four samples per cell
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = GROUND[world.surface((x + 0.25 + (k % 2) / 2) * CELL, (z + 0.25 + (k >> 1) / 2) * CELL)]
          ctx.fillRect((i + (k % 2) / 2) * MAP_PX, (j + (k >> 1) / 2) * MAP_PX, MAP_PX / 2, MAP_PX / 2)
        }
      }
    }
  }

  // follows the player cell by cell: the ground picture is shifted, only its new edge gets painted
  paintMap(gx, gz) {
    const { map: ctx, ground } = this
    const { build, world } = this.g
    const N = MAP_CELLS
    const old = this.corner
    this.corner = { x: gx - (N >> 1), z: gz - (N >> 1), city: `${world.region.seed}:${world.region.epoch}` }
    this.origin = { x: this.corner.x * CELL, z: this.corner.z * CELL }
    const [dx, dz] = old?.city === this.corner.city ? [this.corner.x - old.x, this.corner.z - old.z] : [N, N]
    if (Math.max(Math.abs(dx), Math.abs(dz)) >= N) this.paintCells(ground, 0, 0, N, N)
    else {
      ground.globalCompositeOperation = 'copy'
      ground.drawImage(ground.canvas, -dx * MAP_PX, -dz * MAP_PX)
      ground.globalCompositeOperation = 'source-over'
      if (dx) this.paintCells(ground, dx > 0 ? N - dx : 0, 0, dx > 0 ? N : -dx, N)
      if (dz) this.paintCells(ground, 0, dz > 0 ? N - dz : 0, N, dz > 0 ? N : -dz)
    }
    ctx.drawImage(ground.canvas, 0, 0)
    for (const p of build.pieces.values()) {
      const px = ((p.x - this.origin.x) / CELL) * MAP_PX
      const pz = ((p.z - this.origin.z) / CELL) * MAP_PX
      const edge = p.type === 'wall' || p.type === 'window' || p.type === 'door' || p.type === 'fence'
      ctx.fillStyle = p.type === 'floor' ? '#3a4247' : p.type === 'fence' ? '#8a7a3a' : edge ? '#e0d8c4' : AMBER
      const [w, d] = p.type === 'floor' ? [MAP_PX, MAP_PX] : edge ? (p.side ? [MAP_PX, 1.2] : [1.2, MAP_PX]) : [2.4, 2.4]
      ctx.fillRect(px - w / 2, pz - d / 2, w, d)
    }
  }

  drawRadar() {
    const { g, S, R, scale: k, radar: c } = this
    const p = g.player.body.position
    const { yaw } = g.player
    const key = `${toCell(p.x)}:${toCell(p.z)}:${g.build.pieces.size}:${g.world.region.epoch}:${g.world.region.seed}`
    if (key !== this.mapCell) {
      this.mapCell = key
      this.paintMap(toCell(p.x), toCell(p.z))
    }
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    c.save()
    c.translate(R + 2, R + 2)
    c.save()
    dot(c, 0, 0, R - 2 * S)
    c.clip()
    c.rotate(yaw)
    const size = MAP_CELLS * CELL * k
    c.drawImage(this.map.canvas, (this.origin.x - p.x) * k, (this.origin.z - p.z) * k, size, size)
    const spot = (x, z, color, r) => {
      const [a, b] = [(x - p.x) * k, (z - p.z) * k]
      if (a * a + b * b > R * R) return
      c.fillStyle = color
      dot(c, a, b, r * S)
      c.fill()
    }
    for (const id of g.loot.marked) {
      const o = g.loot.active.get(id)
      if (o) spot(o.x, o.z, '#ffc24a', 2.4)
    }
    for (const bag of g.loot.bags) spot(bag.x, bag.z, '#58c8ff', 3.4)
    for (const e of g.robots.list) if (e.state === 'chase' || e.raid || e.distance < 20) spot(e.pos.x, e.pos.z, '#ff4a36', e.type === 'drone' ? 2.6 : 3.6)
    c.restore()

    c.strokeStyle = 'rgba(0,0,0,.6)'
    c.lineWidth = 1.5 * S
    dot(c, 0, 0, R)
    c.stroke()
    c.fillStyle = '#fff'
    c.beginPath()
    c.moveTo(0, -7 * S)
    c.lineTo(-5 * S, 6 * S)
    c.lineTo(5 * S, 6 * S)
    c.fill()
    const home = g.build.generator ?? { x: CENTER_X, z: CENTER_Z }
    const guide = (to, color, r) => {
      const [dx, dz] = [to.x - p.x, to.z - p.z]
      const far = Math.hypot(dx, dz) * k
      const a = Math.atan2(dz, dx) + yaw
      const out = far > R - 6 * S
      dot(c, Math.cos(a) * (out ? R - 5 * S : far), Math.sin(a) * (out ? R - 5 * S : far), r * S)
      c.lineWidth = 1
      c.fillStyle = c.strokeStyle = color
      out ? c.fill() : c.stroke()
    }
    guide(home, AMBER, 5)
    const goal = g.objectives.target
    if (goal) guide(goal, '#7fe08a', 5.5)

    const w = 110 * S
    const level = g.noiseLevel / 100
    c.fillStyle = 'rgba(0,0,0,.55)'
    c.fillRect(-w / 2, R + 15 * S, w, 5 * S)
    c.fillStyle = level > 0.6 ? '#ff5a3a' : level > 0.3 ? '#ffb03a' : '#7fb0c0'
    c.fillRect(-w / 2, R + 15 * S, w * level, 5 * S)
    c.restore()
  }

  drawAim(dt) {
    const { g, S, aim: c, marker } = this
    const { gun, aiming, bloom, reloading } = g.weapons
    const { ratio, progress } = g.interaction
    marker.t = Math.max(0, marker.t - dt)
    const r = gun && !aiming ? Math.round((6 + (gun.spread + bloom) * 420) * S * 2) / 2 : 0
    const work = progress > 0 && ratio > 0 ? Math.ceil(ratio * 75) / 75 : 0
    const load = reloading > 0 && gun ? Math.ceil((1 - reloading / gun.reload) * 40) / 40 : -1
    const key = `${r}|${marker.t > 0 ? marker.kind : ''}|${work}|${load}`
    if (key === this.aimKey) return
    this.aimKey = key
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    c.translate(this.wide, this.wide)
    const lines = (color, width, from, to, dirs) => {
      c.strokeStyle = color
      c.lineWidth = width * S
      c.beginPath()
      for (const [a, b] of dirs) {
        c.moveTo(a * from, b * from)
        c.lineTo(a * to, b * to)
      }
      c.stroke()
    }
    if (r) lines('rgba(255,255,255,.8)', 2, r, r + 7 * S, [[1, 0], [-1, 0], [0, 1], [0, -1]])
    c.fillStyle = 'rgba(255,255,255,.85)'
    dot(c, 0, 0, 1.6 * S)
    c.fill()
    if (marker.t > 0) lines(marker.kind === 'blocked' ? '#9fb4c0' : '#ff5a3a', 2.4, 7 * S, 14 * S, [[1, 1], [-1, 1], [1, -1], [-1, -1]])
    if (work) {
      const w = 150 * S
      c.fillStyle = 'rgba(0,0,0,.6)'
      c.fillRect(-w / 2, 64 * S, w, 7 * S)
      c.fillStyle = AMBER
      c.fillRect(-w / 2, 64 * S, w * work, 7 * S)
    }
    if (load < 0) return
    c.fillStyle = 'rgba(255,255,255,.8)'
    c.fillRect(-40 * S, 28 * S, 80 * S * load, 3 * S)
  }

  hurt(alpha) {
    const step = Math.round(alpha * 24) / 24
    if (step === this.red) return
    this.red = step
    this.pain.style.visibility = step ? 'visible' : 'hidden'
    this.pain.style.opacity = step
  }

  update(dt) {
    const { g } = this
    this.drawRadar()
    this.drawAim(dt)
    this.city.update(dt)
    this.hurt(Math.max(g.player.pain ?? 0, g.state.get('health') < 25 ? 0.35 + Math.sin(g.time * 5) * 0.12 : 0))
  }
}
