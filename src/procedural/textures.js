import * as THREE from 'three'
import { createRng } from '../core/rng.js'
import { NAMES, NAME_LIST, TEX, TEX_COUNT } from './GeoBuilder.js'

const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`
// second canvas: red is height, green is gloss
const relief = (h, g) => `rgb(${h},${g},0)`
const RUST = [120, 62, 32]
const SOOT = [24, 22, 20]
// facades need one exact wall gloss, the shader reads glass coverage from the rest
const WALL = 51
const GLASS = 255
const NOISE = 256

// tileable value noise, a few octaves starting at the given frequency
function noiseField(seed, freq, octaves) {
  const out = new Float32Array(NOISE * NOISE)
  const rng = createRng(seed)
  let amp = 0.5
  for (let o = 0; o < octaves; o++, freq *= 2, amp *= 0.55) {
    const grid = Float32Array.from({ length: freq * freq }, () => rng.next() - 0.5)
    const at = Array.from({ length: NOISE }, (_, i) => {
      const p = (i / NOISE) * freq
      const f = p - Math.floor(p)
      return [Math.floor(p), (Math.floor(p) + 1) % freq, f * f * (3 - 2 * f)]
    })
    for (let y = 0; y < NOISE; y++) {
      const [y0, y1, fy] = at[y]
      for (let x = 0; x < NOISE; x++) {
        const [x0, x1, fx] = at[x]
        const a = grid[y0 * freq + x0]
        const b = grid[y0 * freq + x1]
        const c = grid[y1 * freq + x0]
        const d = grid[y1 * freq + x1]
        out[y * NOISE + x] += (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * amp * 2
      }
    }
  }
  return out
}

// brushes work in tile units (0 to 1), y runs down from the top of the wall
class Brush {
  constructor(c, a, rng) {
    this.c = c
    this.a = a
    this.rng = rng
  }

  fill(color, height = 128, gloss = 90) {
    this.rect(0, 0, 1, 1, color, height, gloss)
  }

  rect(x, y, w, h, color, height = null, gloss = 90) {
    if (color) {
      this.c.fillStyle = typeof color === 'string' ? color : rgb(color)
      this.c.fillRect(x, y, w, h)
    }
    if (height === null) return
    this.a.fillStyle = relief(height, gloss)
    this.a.fillRect(x, y, w, h)
  }

  blots(count, color, min, max, alpha, gloss = null) {
    const { rng } = this
    for (let i = 0; i < count; i++) {
      const r = rng.range(min, max)
      const [px, py] = [rng.next(), rng.next()]
      for (const x of [px - 1, px, px + 1]) {
        for (const y of [py - 1, py, py + 1]) {
          if (x < -r || y < -r || x > 1 + r || y > 1 + r) continue
          for (const [ctx, tone] of [[this.c, color], [this.a, gloss === null ? null : [110, gloss, 0]]]) {
            if (!tone) continue
            const g = ctx.createRadialGradient(x, y, 0, x, y, r)
            g.addColorStop(0, rgb(tone, alpha))
            g.addColorStop(1, rgb(tone, 0))
            ctx.fillStyle = g
            ctx.fillRect(x - r, y - r, r * 2, r * 2)
          }
        }
      }
    }
  }

  // water marks running down from y
  drip(x, y, w, h, color, alpha) {
    const g = this.c.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, rgb(color, 0))
    g.addColorStop(0.1, rgb(color, alpha * 0.4))
    g.addColorStop(1, rgb(color, 0))
    this.c.fillStyle = g
    // soft at the sides
    for (const k of [1.5, 1, 0.5]) this.c.fillRect(x - (w * k) / 2, y, w * k, h * (0.6 + k * 0.4))
  }

  drips(count, color, alpha) {
    const { rng } = this
    for (let i = 0; i < count; i++) this.drip(rng.next(), rng.next() * 0.6, rng.range(0.004, 0.022), rng.range(0.12, 0.4), color, alpha * rng.range(0.4, 1))
  }

  seam(x, y, w, h, depth = 40) {
    const t = 0.0045
    this.rect(x, y, Math.max(t, w), Math.max(t, h), grey(38, 0.8), depth, 40)
    w < h ? this.rect(x + t, y, t * 0.7, h, grey(235, 0.22)) : this.rect(x, y + t, w, t * 0.7, grey(235, 0.22))
  }

  rivets(points, r = 0.008) {
    for (const [x, y] of points) {
      for (const [ctx, tone] of [[this.c, grey(60, 0.6)], [this.a, relief(230, 120)]]) {
        ctx.fillStyle = tone
        ctx.beginPath()
        ctx.arc(x, y, r, 0, 7)
        ctx.fill()
      }
      this.c.fillStyle = grey(225, 0.8)
      this.c.beginPath()
      this.c.arc(x - r * 0.15, y - r * 0.2, r * 0.75, 0, 7)
      this.c.fill()
    }
  }

  crack(x, y, steps, len, width = 0.003) {
    const { rng } = this
    let a = rng.next() * 6.28
    for (const ctx of [this.c, this.a]) ctx.beginPath()
    for (const ctx of [this.c, this.a]) ctx.moveTo(x, y)
    for (let i = 0; i < steps; i++) {
      a += rng.range(-0.8, 0.8)
      x += Math.cos(a) * len
      y += Math.sin(a) * len
      for (const ctx of [this.c, this.a]) ctx.lineTo(x, y)
    }
    this.c.strokeStyle = grey(26, 0.75)
    this.c.lineWidth = width
    this.c.stroke()
    this.a.strokeStyle = relief(20, 30)
    this.a.lineWidth = width * 1.4
    this.a.stroke()
  }

  bricks(rows, cols, tones, mortar) {
    const { rng } = this
    this.fill(mortar, 70, WALL)
    const [w, h] = [1 / cols, 1 / rows]
    const gap = Math.max(0.0022, h * 0.13)
    for (let j = 0; j < rows; j++) {
      for (let i = -1; i < cols; i++) {
        const [r, g, b] = rng.pick(tones)
        const k = rng.range(0.9, 1.06)
        const x = (i + (j % 2) / 2) * w
        // the brick cut by the tile border has to match on both sides
        if (i < 0 && j % 2 === 0) continue
        if (i === cols - 1 && j % 2) continue
        const color = [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)].map(Math.round)
        const lift = rng.int(170, 215)
        this.rect(x + gap / 2, j * h + gap / 2, w - gap, h - gap, color, lift, WALL)
        if (i < 0) this.rect(x + 1 + gap / 2, j * h + gap / 2, w - gap, h - gap, color, lift, WALL)
      }
    }
  }

  text(str, x, y, size, color, font = '900', align = 'center', width = undefined) {
    const { c } = this
    c.save()
    // canvas text breaks at sub-pixel sizes, so it is drawn at 100 units and scaled down
    c.translate(x, y)
    c.scale(size / 100, size / 100)
    c.font = `${font} 100px "Arial Narrow", Impact, "Bahnschrift", sans-serif`
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(str, 0, 0, width && (width / size) * 100)
    c.restore()
  }

  scrawl(x, y, size, color) {
    const { rng, c } = this
    c.strokeStyle = color
    c.lineCap = c.lineJoin = 'round'
    c.lineWidth = size * 0.09
    c.beginPath()
    c.moveTo(x, y)
    for (let i = 1; i < 7; i++) {
      const px = x + (i / 6) * size * 2.2
      c.bezierCurveTo(px - size * 0.4, y - rng.next() * size, px - size * 0.1, y + rng.next() * size * 0.8, px, y + rng.range(-0.4, 0.4) * size)
    }
    c.stroke()
  }
}

const M = 1 / 6
// magenta marks plaster, the shader swaps it for the colour of the building
const wash = (v, a = 1) => `rgba(${v},${Math.round(v * 0.6)},${v},${a})`

// window with a frame and a ledge; metres measured from the tile's lower left corner
function windowAt(t, x, y, w, h, { frame = [206, 203, 196], ledge = 214, cols = 1, rows = 1, bar = 0.05, deep = 40, grill = 0, X = M, Y = M } = {}) {
  const [px, py, pw, ph] = [x * X, 1 - (y + h) * Y, w * X, h * Y]
  if (ledge) {
    t.rect(px - 0.12 * X, py + ph, pw + 0.24 * X, 0.1 * Y, grey(ledge), 250, WALL)
    t.drip(px - 0.1 * X, py + ph + 0.1 * Y, 0.07 * X, 0.8 * Y, SOOT, 0.3)
    t.drip(px + pw + 0.03 * X, py + ph + 0.1 * Y, 0.07 * X, 0.6 * Y, SOOT, 0.26)
  }
  t.rect(px, py, pw, ph, frame, 90, WALL)
  const [bx, by] = [bar * X, bar * Y]
  const [gw, gh] = [(pw - bx * (cols + 1)) / cols, (ph - by * (rows + 1)) / rows]
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [gx, gy] = [px + bx + i * (gw + bx), py + by + j * (gh + by)]
      t.rect(gx, gy, gw, gh, [34, 40, 44], deep, GLASS)
      const g = t.c.createLinearGradient(gx, gy, gx + gw, gy + gh)
      g.addColorStop(0, 'rgba(8,10,12,0.7)')
      g.addColorStop(1, 'rgba(70,80,86,0.35)')
      t.c.fillStyle = g
      t.c.fillRect(gx, gy, gw, gh)
    }
  }
  for (let i = 1; i < grill; i++) t.rect(px + (i / grill) * pw - 0.012 * X, py, 0.024 * X, ph, grey(214), 210, WALL)
  if (grill) for (const k of [0.3, 0.7]) t.rect(px, py + ph * k, pw, 0.024 * Y, grey(214), 210, WALL)
  // the reveal throws a shadow over the top of the glass
  const g = t.c.createLinearGradient(0, py, 0, py + ph * 0.25)
  g.addColorStop(0, 'rgba(0,0,0,0.5)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  t.c.fillStyle = g
  t.c.fillRect(px, py, pw, ph * 0.25)
}
// painted wall that years of rain have stained
function plaster(t, v = 226, dirt = 1) {
  t.fill(wash(v), 170, WALL)
  for (let i = 0; i < 9; i++) t.rect(t.rng.next(), t.rng.next(), t.rng.range(0.1, 0.4), t.rng.range(0.05, 0.2), wash(t.rng.int(190, 245), 0.16))
  t.blots(Math.round(7 * dirt), [96, 88, 78], 0.05, 0.2, 0.16)
  t.blots(Math.round(4 * dirt), [70, 84, 58], 0.03, 0.12, 0.16)
}
// slats of a wooden shutter
function louvre(t, x, y, w, h, tone, X = M, Y = M, step = 0.09) {
  t.rect(x * X, 1 - (y + h) * Y, w * X, h * Y, tone, 190, WALL)
  for (let k = 0.05; k < h - 0.05; k += step) t.rect((x + 0.05) * X, 1 - (y + k) * Y, (w - 0.1) * X, step * 0.4 * Y, 'rgba(0,0,0,0.34)', 90, WALL)
}

const SIGN_LIST = [
  ['WARUNG TEGAL', '#c9a21c', '#1c1812'], ['BENGKEL MOTOR', '#8c1c1c', '#f7e9c8'], ['APOTEK', '#e8ece9', '#1f6b52'], ['NASI PADANG', '#a3281c', '#ffe08a'],
  ['FOTOKOPI & ATK', '#1d3f6e', '#f2efe6'], ['TOKO BESI', '#d86f1c', '#16130f'], ['PANGKAS RAMBUT', '#e9e6df', '#22355c'], ['PULSA & KUOTA', '#23262b', '#7ad0e8'],
  ['TOKO KELONTONG', '#2f6b3c', '#f4f1e4'], ['BAKSO & MIE AYAM', '#f0e7d2', '#a02418'], ['GROSIR SEMBAKO', '#2c4a34', '#f0e6c4'], ['LAUNDRY KILOAN', '#2a6f97', '#eef6f8'],
  ['TOKO EMAS', '#e2c21f', '#8c1a14'], ['KOPI TUBRUK', '#3a2418', '#f3dcae'], ['SERVIS ELEKTRONIK', '#1b1b1f', '#e4b53a'], ['TEKSTIL & BATIK', '#4a2130', '#f2c9a0'],
]
const BOARD_LIST = [
  ['VOLTA', 'isi ulang hidupmu', '#12243a', '#f0b429'], ['ES TEH BAJA', 'segar walau berkarat', '#8e1a16', '#f4e6cc'], ['JAKARTA PINTAR', 'kota yang mengatur dirinya sendiri', '#d6cbb4', '#1f2a33'], ['GARUDA MOTOR', 'jalan terus', '#20242a', '#d8dde0'],
  ['RADIO RUIN 98.7', 'satu-satunya yang mengudara', '#e0a81e', '#1b1712'], ['TIRTA', 'air bersih, mungkin', '#19586e', '#e4f1f2'], ['KRETEK MESIN', 'asapnya bukan dari kami', '#5c2f1c', '#ecd2a4'], ['ZONA PATROLI', 'matikan senter anda', '#c9c4b6', '#a01c14'],
]
// arrow and names on the green boards, same order as ROUTE_AT in props.js
const ROUTE_LIST = [['Gambir', 'Monas'], ['Senen', 'Salemba'], ['Tanah Abang', 'Slipi'], ['Kemayoran', 'Tj. Priok'], ['Menteng', 'Cikini'], ['Senayan', 'Semanggi'], ['Cempaka Putih', 'Rawamangun'], ['Pasar Baru', 'Kota']]

const painters = {
  [TEX.PANEL]: { bump: 1.4, stain: 0.12, paint(t) {
    const { rng } = t
    t.fill(grey(182), 170, 110)
    for (const [x, y, w, h] of [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 1, 0.5]]) {
      t.rect(x, y, w, h, grey(rng.int(120, 230), 0.14))
      t.seam(x, y, w, 0.006)
      t.seam(x, y, 0.006, h)
      t.rivets([[x + 0.035, y + 0.04], [x + w - 0.03, y + 0.04], [x + 0.035, y + h - 0.03], [x + w - 0.03, y + h - 0.03]])
    }
    t.rect(0.1, 0.62, 0.3, 0.2, grey(120), 120, 60)
    for (let i = 0; i < 6; i++) t.rect(0.115, 0.637 + i * 0.03, 0.27, 0.012, grey(30), 10, 30)
    t.blots(5, RUST, 0.03, 0.09, 0.3, 30)
    t.drips(16, RUST, 0.34)
    t.drips(12, SOOT, 0.3)
  } },
  [TEX.FLOOR]: { bump: 1.6, stain: 0.22, paint(t) {
    const { rng } = t
    t.fill(grey(150), 128, 100)
    for (const [x, y] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
      t.rect(x, y, 0.5, 0.5, grey(rng.int(60, 210), 0.12))
      for (let j = 0; j < 8; j++) {
        for (let i = 0; i < 8; i++) {
          for (const [ctx, tone] of [[t.c, grey(225, 0.18)], [t.a, relief(230, 150)]]) {
            ctx.save()
            ctx.translate(x + 0.031 + i * 0.0625, y + 0.031 + j * 0.0625)
            ctx.rotate((i + j) % 2 ? 0.8 : -0.8)
            ctx.fillStyle = tone
            ctx.fillRect(-0.017, -0.005, 0.034, 0.01)
            ctx.restore()
          }
        }
      }
      t.seam(x, y, 0.5, 0.006)
      t.seam(x, y, 0.006, 0.5)
    }
    t.blots(6, RUST, 0.03, 0.1, 0.25, 40)
  } },
  [TEX.CONCRETE]: { bump: 1, stain: 0.14, grain: 0.05, paint(t) {
    t.fill('rgb(168,165,158)', 140, 60)
    t.blots(14, [116, 113, 108], 0.06, 0.24, 0.16)
    t.blots(10, [206, 202, 194], 0.05, 0.2, 0.12)
    t.seam(0, 0, 1, 0.005)
    t.crack(0.2, 0.3, 9, 0.05)
    t.crack(0.7, 0.8, 7, 0.05)
    t.drips(12, SOOT, 0.32)
  } },
  [TEX.RUST]: { bump: 2, stain: 0.5, grain: 0.16, paint(t) {
    t.fill('rgb(150,122,104)', 130, 60)
    t.blots(34, RUST, 0.03, 0.16, 0.5)
    t.blots(18, [58, 34, 22], 0.02, 0.09, 0.5)
    t.seam(0, 0, 1, 0.006)
    t.rivets([0.06, 0.31, 0.56, 0.81].flatMap((x) => [[x, 0.06], [x, 0.56]]))
  } },
  [TEX.HAZARD]: { bump: 0.8, stain: 0.35, paint(t) {
    t.fill('rgb(196,146,38)', 150, 90)
    for (const [ctx, tone] of [[t.c, 'rgb(34,32,30)'], [t.a, relief(150, 80)]]) {
      ctx.fillStyle = tone
      for (let i = -4; i < 8; i++) {
        const x = i / 4
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x + 1 / 8, 0)
        ctx.lineTo(x + 1 / 8 + 1, 1)
        ctx.lineTo(x + 1, 1)
        ctx.fill()
      }
    }
    t.blots(18, [96, 88, 78], 0.03, 0.12, 0.5, 30)
  } },
  [TEX.PIPE]: { bump: 0.7, stain: 0.12, grain: 0.03, paint(t) {
    t.fill(grey(192), 140, 150)
    t.blots(9, RUST, 0.03, 0.12, 0.4, 40)
    t.blots(8, SOOT, 0.03, 0.12, 0.3)
    t.seam(0, 0.5, 1, 0.006)
  } },
  [TEX.TECH]: { bump: 2.4, stain: 0.2, paint(t) {
    const { rng } = t
    t.fill(grey(110), 90, 90)
    for (let i = 0; i < 26; i++) {
      const [x, y, w, h] = [rng.int(0, 13) / 16, rng.int(0, 13) / 16, rng.int(1, 4) / 16, rng.int(1, 3) / 16]
      t.rect(x, y, w, h, grey(36), 40, 40)
      t.rect(x + 0.006, y + 0.006, w - 0.014, h - 0.014, grey(rng.int(96, 180)), rng.int(120, 220), 120)
      if (rng.chance(0.4)) for (let k = 0; k < 4; k++) t.rect(x + 0.014, y + 0.012 + k * 0.012, w - 0.03, 0.005, grey(26), 40, 30)
    }
    for (let i = 0; i < 12; i++) t.rect(rng.next(), rng.next(), 0.012, 0.012, rng.pick(['#d8553a', '#d9b23a', '#5ad0a8', '#dddddd']))
    t.blots(6, RUST, 0.03, 0.1, 0.3)
  } },
  [TEX.CONTAINER]: { bump: 3, stain: 0.22, paint(t) {
    t.fill(grey(196), 128, 90)
    for (let i = 0; i < 12; i++) {
      for (const [ctx, tones] of [[t.c, [grey(150), grey(212), grey(206), grey(136), grey(150)]], [t.a, [relief(30, 80), relief(225, 100), relief(225, 100), relief(30, 80), relief(30, 80)]]]) {
        const g = ctx.createLinearGradient(i / 12, 0, (i + 1) / 12, 0)
        ;[0, 0.25, 0.55, 0.8, 1].forEach((s, k) => g.addColorStop(s, tones[k]))
        ctx.fillStyle = g
        ctx.fillRect(i / 12, 0, 1 / 12 + 0.002, 1)
      }
    }
    t.blots(14, RUST, 0.02, 0.1, 0.5, 30)
    t.drips(22, RUST, 0.5)
  } },
  [TEX.GRATE]: { bump: 2.5, stain: 0.15, paint(t) {
    t.fill(grey(20), 10, 30)
    for (let i = 0; i < 16; i++) {
      t.rect(i / 16, 0, 0.02, 1, grey(165), 220, 120)
      if (i % 2 === 0) t.rect(0, i / 16, 1, 0.026, grey(150), 200, 120)
    }
    t.blots(8, RUST, 0.03, 0.12, 0.35)
  } },
  [TEX.PLATE]: { bump: 0.8, stain: 0.16, paint(t) {
    t.fill(grey(212), 140, 140)
    t.blots(8, [130, 130, 134], 0.02, 0.1, 0.3, 70)
    t.blots(3, RUST, 0.02, 0.05, 0.3, 40)
  } },
  [TEX.RUBBER]: { bump: 1, stain: 0.12, paint(t) {
    t.fill(grey(128), 150, 50)
    for (let i = 0; i < 8; i++) t.rect(0, i / 8, 1, 0.02, grey(64), 40, 40)
  } },
  [TEX.SCREEN]: { bump: 0, stain: 0, grain: 0, paint(t) {
    const { rng } = t
    t.fill(grey(110), 128, 200)
    for (let j = 0; j < 24; j++) {
      let x = rng.next() * 0.1
      while (x < 1) {
        const w = rng.range(0.02, 0.14)
        t.rect(x, j / 24 + 0.008, w, 0.02, grey(rng.int(150, 255)))
        x += w + rng.range(0.01, 0.06)
      }
    }
  } },
  [TEX.ASPHALT]: { bump: 1, stain: 0.12, grain: 0.13, paint(t) {
    const { rng } = t
    t.fill('rgb(98,97,95)', 128, 70)
    for (let i = 0; i < 1500; i++) {
      const v = rng.int(74, 138)
      const s = rng.range(0.002, 0.0045)
      t.rect(rng.next(), rng.next(), s, s, grey(v, 0.45), rng.int(120, 180), 80)
    }
    // old repairs
    t.rect(0.08, 0.55, 0.3, 0.22, grey(62, 0.5))
    t.rect(0.62, 0.1, 0.18, 0.34, grey(78, 0.5))
    t.blots(9, [52, 50, 48], 0.04, 0.16, 0.24, 120)
    for (const [x, y] of [[0.1, 0.1], [0.55, 0.62], [0.82, 0.3], [0.3, 0.85], [0.45, 0.3]]) t.crack(x, y, 10, 0.045, 0.0035)
  } },
  [TEX.SIDEWALK]: { bump: 1.1, stain: 0.14, grain: 0.07, paint(t) {
    const { rng } = t
    t.fill('rgb(158,154,146)', 150, 60)
    for (const [x, y] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
      t.rect(x, y, 0.5, 0.5, grey(rng.int(80, 210), 0.12))
      t.rect(x, y, 0.5, 0.008, grey(70), 30, 30)
      t.rect(x, y, 0.008, 0.5, grey(70), 30, 30)
    }
    t.blots(26, [84, 82, 78], 0.005, 0.012, 0.6)
    t.blots(10, [88, 84, 78], 0.05, 0.2, 0.3)
    t.crack(0.6, 0.2, 9, 0.04)
    t.crack(0.15, 0.7, 8, 0.05)
  } },
  [TEX.ROOF]: { bump: 1, stain: 0.2, grain: 0.14, paint(t) {
    t.fill('rgb(92,89,86)', 128, 60)
    for (let i = 0; i < 4; i++) t.rect(0, i / 4, 1, 0.014, grey(56), 200, 90)
    t.blots(18, [130, 124, 114], 0.04, 0.16, 0.3)
    t.blots(12, [48, 46, 44], 0.03, 0.12, 0.5, 130)
  } },
  [TEX.DIRT]: { bump: 1.8, stain: 0.3, grain: 0.16, paint(t) {
    const { rng } = t
    t.fill('rgb(116,103,84)', 110, 30)
    t.blots(34, [82, 72, 56], 0.03, 0.16, 0.5)
    t.blots(20, [104, 108, 66], 0.05, 0.18, 0.42)
    for (let i = 0; i < 900; i++) {
      const s = rng.range(0.003, 0.014)
      t.rect(rng.next(), rng.next(), s, s * 0.8, grey(rng.int(90, 170), 0.7), rng.int(130, 240), 30)
    }
    for (let i = 0; i < 700; i++) t.rect(rng.next(), rng.next(), 0.0022, rng.range(0.01, 0.03), [118, 118, 70].map((v) => v + rng.int(-22, 22)), 190, 30)
  } },
  [TEX.PAINT]: { bump: 0.2, stain: 0.07, paint(t) {
    t.fill(grey(236), 128, 236)
    t.blots(12, [150, 142, 130], 0.05, 0.2, 0.16, 150)
  } },
  [TEX.WOOD]: { bump: 2, stain: 0.3, grain: 0.1, paint(t) {
    const { rng } = t
    for (let i = 0; i < 8; i++) {
      const k = rng.range(0.78, 1.12)
      t.rect(0, i / 8, 1, 1 / 8, [150 * k, 120 * k, 88 * k].map(Math.round), 160, 50)
      for (let j = 0; j < 9; j++) t.rect(0, (i + rng.next()) / 8, 1, 0.002, 'rgba(70,48,30,0.35)')
      t.rect(0, i / 8, 1, 0.007, grey(32), 20, 20)
    }
  } },
  [TEX.SIGN]: { bump: 0, stain: 0.2, grain: 0.05, paint(t) {
    SIGN_LIST.forEach(([name, back, front], i) => {
      const [x, y] = [(i % 2) / 2, Math.floor(i / 2) / 8]
      t.rect(x, y, 0.5, 0.125, back, 128, 120)
      t.rect(x + 0.006, y + 0.006, 0.488, 0.113, front)
      t.rect(x + 0.01, y + 0.01, 0.48, 0.105, back)
      t.text(name, x + 0.25, y + 0.066, 0.085, front, '900', 'center', 0.44)
    })
    t.drips(20, SOOT, 0.3)
  } },
  [TEX.BOARD]: { bump: 0, stain: 0.22, grain: 0.05, paint(t) {
    const { rng } = t
    BOARD_LIST.forEach(([name, line, back, front], i) => {
      const [x, y] = [(i % 2) / 2, Math.floor(i / 2) / 4]
      t.rect(x, y, 0.5, 0.25, back, 128, 60)
      t.c.save()
      t.c.beginPath()
      t.c.rect(x, y, 0.5, 0.25)
      t.c.clip()
      t.c.globalAlpha = 0.16
      t.c.fillStyle = front
      t.c.beginPath()
      t.c.arc(x + rng.range(0.1, 0.45), y + rng.range(0.05, 0.2), rng.range(0.08, 0.15), 0, 7)
      t.c.fill()
      t.c.fillRect(x, y + 0.19, 0.5, 0.06)
      t.c.restore()
      t.text(name, x + 0.25, y + 0.1, 0.1, front, '900', 'center', 0.44)
      t.text(line, x + 0.25, y + 0.185, 0.032, front, '600', 'center', 0.42)
    })
    t.drips(26, SOOT, 0.35)
  } },
  [TEX.TILES]: { bump: 2.6, stain: 0.2, grain: 0.06, paint(t) {
    const { rng } = t
    t.fill(grey(60), 20, 30)
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 10; i++) {
        const v = rng.int(158, 226)
        const x = (i + (j % 2) / 2) / 10
        for (const o of x > 0.9 ? [0, -1] : [0]) {
          t.rect(x + o + 0.004, j / 8, 0.092, 0.118, grey(v), 170, 60)
          t.rect(x + o + 0.012, j / 8, 0.03, 0.118, grey(Math.min(255, v + 22)), 235, 70)
          t.rect(x + o + 0.07, j / 8, 0.026, 0.118, grey(v - 40), 90, 50)
          t.rect(x + o + 0.004, j / 8 + 0.094, 0.092, 0.024, grey(v - 26, 0.7))
        }
      }
      t.rect(0, (j + 1) / 8 - 0.008, 1, 0.008, 'rgba(0,0,0,0.55)', 20, 30)
    }
    t.blots(12, [64, 66, 54], 0.05, 0.2, 0.4)
    t.blots(9, [40, 38, 36], 0.03, 0.1, 0.4)
  } },
  [TEX.ZINC]: { bump: 2.4, stain: 0.18, paint(t) {
    const { rng } = t
    t.fill(grey(206), 128, 120)
    for (let i = 0; i < 20; i++) {
      for (const [ctx, tones] of [[t.c, [grey(150), grey(226), grey(170)]], [t.a, [relief(40, 90), relief(230, 130), relief(40, 90)]]]) {
        const g = ctx.createLinearGradient(i / 20, 0, (i + 1) / 20, 0)
        tones.forEach((c, k) => g.addColorStop(k / 2, c))
        ctx.fillStyle = g
        ctx.fillRect(i / 20, 0, 1 / 20 + 0.001, 1)
      }
    }
    for (const y of [0, 0.5]) t.rect(0, y, 1, 0.007, 'rgba(0,0,0,0.5)', 60, 60)
    for (const x of [0.2, 0.7]) t.rect(x, 0, 0.24, 0.5, rgb(RUST, rng.range(0.1, 0.35)))
    t.blots(16, RUST, 0.03, 0.14, 0.6, 30)
    t.drips(26, RUST, 0.6)
  } },
  [TEX.GRASS]: { bump: 1.8, stain: 0.3, grain: 0.14, paint(t) {
    const { rng } = t
    t.fill('rgb(88,104,48)', 110, 30)
    t.blots(26, [70, 88, 36], 0.05, 0.2, 0.5)
    t.blots(18, [136, 128, 72], 0.04, 0.16, 0.45)
    t.blots(5, [112, 92, 66], 0.03, 0.09, 0.6)
    for (let i = 0; i < 3200; i++) {
      const k = rng.range(0.7, 1.4)
      t.rect(rng.next(), rng.next(), 0.0024, rng.range(0.008, 0.026), [98 * k, 116 * k, 52 * k].map(Math.round), rng.int(140, 230), 40)
    }
  } },
  [TEX.LEAF]: { bump: 2.2, stain: 0.2, grain: 0.05, paint(t) {
    const { rng } = t
    t.fill('rgb(26,40,18)', 20, 30)
    for (let i = 0; i < 1500; i++) {
      const k = 0.5 + (i / 1500) * 0.62 + rng.range(-0.1, 0.1)
      const [x, y, a, l] = [rng.next(), rng.next(), rng.next() * 6.28, rng.range(0.016, 0.03)]
      for (const ox of [-1, 0, 1]) {
        for (const oy of [-1, 0, 1]) {
          if (x + ox < -0.06 || x + ox > 1.06 || y + oy < -0.06 || y + oy > 1.06) continue
          for (const [ctx, tone] of [[t.c, rgb([92 * k, 128 * k, 50 * k].map(Math.round))], [t.a, relief(Math.min(255, Math.round(60 + k * 150)), 110)]]) {
            ctx.save()
            ctx.translate(x + ox, y + oy)
            ctx.rotate(a)
            ctx.fillStyle = tone
            ctx.beginPath()
            ctx.ellipse(0, 0, l, l * 0.4, 0, 0, 7)
            ctx.fill()
            ctx.restore()
          }
        }
      }
    }
  } },
  [TEX.MARBLE]: { bump: 0.5, stain: 0.08, grain: 0.02, paint(t) {
    const { rng } = t
    t.fill('rgb(224,221,214)', 150, 170)
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) t.rect(i / 4, j / 4, 0.25, 0.25, grey(rng.int(150, 255), 0.16))
    t.blots(12, [190, 186, 178], 0.05, 0.25, 0.3)
    for (let k = 0; k < 4; k++) {
      t.rect(k / 4, 0, 0.0035, 1, grey(136), 60, 90)
      t.rect(0, k / 4, 1, 0.0035, grey(136), 60, 90)
    }
    t.drips(14, [104, 98, 88], 0.3)
  } },
  [TEX.BALLAST]: { bump: 2.6, stain: 0.2, grain: 0.1, paint(t) {
    const { rng } = t
    t.fill('rgb(58,54,50)', 30, 20)
    for (let i = 0; i < 1500; i++) {
      const [x, y, r] = [rng.next(), rng.next(), rng.range(0.008, 0.02)]
      const v = rng.int(92, 176)
      for (const [ctx, tone] of [[t.c, rgb([v, v * 0.94, v * 0.87].map(Math.round))], [t.a, relief(rng.int(130, 250), 40)]]) {
        ctx.fillStyle = tone
        ctx.beginPath()
        for (let k = 0; k < 6; k++) ctx.lineTo(x + Math.cos(k * 1.05 + v) * r * (0.75 + ((v * (k + 3)) % 7) / 14), y + Math.sin(k * 1.05 + v) * r)
        ctx.fill()
      }
    }
    t.blots(8, RUST, 0.05, 0.2, 0.25)
  } },
  // interlocking pavers
  [TEX.PAVING]: { bump: 1.6, stain: 0.16, grain: 0.07, paint(t) {
    const { rng } = t
    t.fill(grey(118), 40, 30)
    const n = 16
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = (i - j + 64) % 4
        const v = rng.int(158, 178)
        const tone = rng.chance(0.14) ? [v, v * 0.84, v * 0.77].map(Math.round) : grey(v)
        if (k === 0) for (const o of i === n - 1 ? [0, -1] : [0]) t.rect(i / n + o + 0.003, j / n + 0.003, 2 / n - 0.006, 1 / n - 0.006, tone, rng.int(170, 220), 70)
        if (k === 2) for (const o of j === n - 1 ? [0, -1] : [0]) t.rect(i / n + 0.003, j / n + o + 0.003, 1 / n - 0.006, 2 / n - 0.006, tone, rng.int(170, 220), 70)
      }
    }
    t.blots(10, [70, 72, 58], 0.05, 0.18, 0.3)
  } },
  [TEX.ROUTE]: { bump: 0, stain: 0.1, grain: 0.03, paint(t) {
    ROUTE_LIST.forEach(([a, b], i) => {
      const [x, y] = [(i % 2) / 2, Math.floor(i / 2) / 4]
      t.rect(x, y, 0.5, 0.25, '#0c5a34', 128, 120)
      t.rect(x + 0.008, y + 0.01, 0.484, 0.23, '#f2f3ee')
      t.rect(x + 0.013, y + 0.016, 0.474, 0.218, '#0c5a34')
      t.text(a, x + 0.115, y + 0.085, 0.085, '#f2f3ee', '700', 'left', 0.36)
      t.text(b, x + 0.115, y + 0.17, 0.07, '#f2f3ee', '700', 'left', 0.36)
      const [cx, cy] = [x + 0.062, y + 0.125]
      t.rect(cx - 0.008, cy - 0.03, 0.016, 0.09, '#f2f3ee')
      t.c.beginPath()
      for (const [px, py] of [[0, -0.075], [0.032, -0.02], [-0.032, -0.02]]) t.c.lineTo(cx + px, cy + py)
      t.c.fill()
    })
    t.drips(12, SOOT, 0.25)
  } },
  [TEX.NAME]: { bump: 0, stain: 0.12, grain: 0.03, paint(t) {
    const [w, h] = [1 / NAMES[0], 1 / NAMES[1]]
    NAME_LIST.forEach((name, i) => {
      const [x, y] = [(i % 2) * w, Math.floor(i / 2) * h]
      const [back, front] = i === 0 ? ['#d9a51d', '#17140e'] : i < 5 ? ['#c4411a', '#f6f1e6'] : /RI KE|SELAMAT/.test(name) ? ['#a81414', '#f7f3ea'] : /HALTE/.test(name) ? ['#123a7a', '#f2f4f4'] : /KANTOR|BALAI|MUSEUM|GEDUNG/.test(name) ? ['#ece8da', '#1c3a24'] : /SAKIT/.test(name) ? ['#eef1ee', '#157a4a'] : ['#1d2229', '#f0c14a']
      t.rect(x, y, w, h, back, 128, 120)
      t.text(name, x + w / 2, y + h * 0.54, h * 0.78, front, '700', 'center', w * 0.9)
    })
    t.drips(16, SOOT, 0.25)
  } },
  [TEX.PLASTER]: { bump: 1, stain: 0.14, grain: 0.05, facade: true, paint(t) {
    plaster(t, 226, 1.6)
    t.rect(0, 1 - 0.5 * M, 1, 0.5 * M, 'rgba(66,60,52,0.24)')
    t.crack(0.2, 0.3, 9, 0.04)
    t.crack(0.7, 0.7, 7, 0.04)
    t.drips(20, SOOT, 0.34)
  } },
  [TEX.MURAL]: { bump: 1, stain: 0.14, grain: 0.05, facade: true, paint(t) {
    const { rng } = t
    plaster(t, 226, 1.4)
    t.c.globalAlpha = 0.86
    t.rect(0.04, 0.42, 0.56, 0.46, '#1f5f78')
    t.rect(0.04, 0.7, 0.56, 0.18, '#d9a51d')
    // the monument in front of a sun
    t.c.fillStyle = '#e8e2cf'
    t.c.beginPath()
    t.c.arc(0.32, 0.6, 0.1, 0, 7)
    t.c.fill()
    t.rect(0.308, 0.5, 0.024, 0.3, '#20303a')
    t.rect(0.27, 0.77, 0.1, 0.02, '#20303a')
    t.text('BERTAHAN', 0.32, 0.835, 0.075, '#20303a', '900', 'center', 0.5)
    for (const color of ['#ecebe4', '#2c4f8a', '#20242a', '#d9a51d', '#2f7a4a']) t.scrawl(rng.range(0.6, 0.8), rng.range(0.5, 0.9), rng.range(0.05, 0.1), color)
    for (let i = 0; i < 5; i++) t.rect(0.64 + (i % 3) * 0.1, 0.42 + Math.floor(i / 3) * 0.12, 0.085, 0.1, rng.pick(['#e9e7df', '#e2c21f', '#dfe6ea']), 190, WALL)
    t.c.globalAlpha = 1
    t.drips(18, SOOT, 0.36)
  } },
  // two shop houses side by side, 9 by 6 metres
  [TEX.RUKO]: { bump: 1.5, stain: 0.13, grain: 0.04, facade: true, paint(t) {
    const [X, Y] = [1 / 9, 1 / 6]
    plaster(t, 224)
    const put = (x, y, w, h, c, lift = 200) => t.rect(x * X, 1 - (y + h) * Y, w * X, h * Y, c, lift, WALL)
    for (const y of [0, 3]) {
      windowAt(t, 0.45, y + 0.95, 3.6, 1.45, { cols: 4, rows: 1, X, Y, frame: [96, 92, 86] })
      windowAt(t, 0.45, y + 2.4, 3.6, 0.36, { cols: 4, rows: 1, X, Y, ledge: 0, frame: [96, 92, 86] })
      // the neighbour: a door to the balcony, roster blocks and a small window
      windowAt(t, 5, y + 0.1, 0.95, 2.2, { X, Y, ledge: 0, frame: [120, 84, 56], cols: 1, rows: 2 })
      windowAt(t, 6.3, y + 0.95, 1.9, 1.35, { X, Y, cols: 2, grill: 7 })
      for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) put(5 + i * 0.27, y + 2.42 + j * 0.2, 0.2, 0.14, [44, 40, 38], 30)
      put(0, y - 0.05, 9, 0.12, grey(206), 240)
    }
    for (const x of [0, 4.4, 8.9]) put(x, 0, 0.12, 6, wash(190), 235)
    t.drips(26, SOOT, 0.36)
  } },
  // tall shuttered doors below, windows above
  [TEX.COLONIAL]: { bump: 1.5, stain: 0.1, grain: 0.03, facade: true, paint(t) {
    plaster(t, 236, 0.6)
    const put = (x, y, w, h, c, lift = 200) => t.rect(x * M, 1 - (y + h) * M, w * M, h * M, c, lift, WALL)
    const green = [86, 112, 92]
    for (const x of [0, 3]) {
      for (const [y, h] of [[0.12, 2.2], [3.75, 1.4]]) {
        put(x + 0.72, y - 0.06, 1.56, h + 0.5, grey(244), 236)
        windowAt(t, x + 1.02, y, 0.96, h, { cols: 2, rows: y > 1 ? 2 : 4, ledge: y > 1 ? 236 : 0, frame: [236, 234, 228] })
        for (const o of [0.5, 2]) louvre(t, x + o, y, 0.48, h, green)
        // half round light over the opening
        t.c.fillStyle = grey(236)
        t.a.fillStyle = relief(235, WALL)
        for (const c of [t.c, t.a]) {
          c.beginPath()
          c.arc((x + 1.5) * M, 1 - (y + h) * M, 0.62 * M, Math.PI, 0)
          c.fill()
        }
        t.c.fillStyle = 'rgb(38,44,48)'
        t.a.fillStyle = relief(50, GLASS)
        for (const c of [t.c, t.a]) {
          c.beginPath()
          c.arc((x + 1.5) * M, 1 - (y + h) * M, 0.44 * M, Math.PI, 0)
          c.fill()
        }
      }
      put(x - 0.14, 0, 0.28, 6, grey(240), 240)
    }
    put(5.86, 0, 0.14, 6, grey(240), 240)
    put(0, 3, 6, 0.16, grey(246), 250)
    put(0, 5.84, 6, 0.16, grey(246), 250)
    put(0, 3.16, 6, 0.05, grey(150), 120)
    t.drips(12, SOOT, 0.22)
  } },
  [TEX.OFFICE]: { bump: 1.2, stain: 0.08, grain: 0.02, facade: true, paint(t) {
    t.fill('rgb(74,92,100)', 200, WALL)
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 4; x++) {
        const px = x / 4 + 0.008
        t.rect(px, y / 2 + 0.13, 0.234, 0.36, [28, 44, 54], 60, GLASS)
        t.rect(px, y / 2 + 0.02, 0.234, 0.1, [46, 66, 76], 80, 150)
      }
      t.rect(0, y / 2, 1, 0.014, [186, 192, 194], 240, WALL)
      t.rect(0, y / 2 + 0.122, 1, 0.008, [128, 138, 142], 180, WALL)
    }
    for (let x = 0; x < 4; x++) t.rect(x / 4, 0, 0.008, 1, [172, 180, 184], 240, WALL)
  } },
  // deep windows in a grid of concrete
  [TEX.GRID]: { bump: 2, stain: 0.1, grain: 0.03, facade: true, paint(t) {
    plaster(t, 236, 0.7)
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 4; x++) {
        const [px, py] = [x / 4 + 0.045, y / 2 + 0.1]
        t.rect(px - 0.012, py - 0.012, 0.184, 0.334, wash(150), 120, WALL)
        t.rect(px, py, 0.16, 0.31, [32, 42, 48], 30, GLASS)
        t.rect(px, py, 0.16, 0.055, 'rgba(0,0,0,0.5)')
        t.rect(px + 0.078, py, 0.006, 0.31, grey(120), 120, WALL)
        t.drip(px + 0.01, py + 0.322, 0.012, 0.08, SOOT, 0.4)
        t.drip(px + 0.13, py + 0.322, 0.012, 0.08, SOOT, 0.36)
      }
      t.rect(0, y / 2, 1, 0.01, wash(196), 100, WALL)
    }
    t.drips(12, SOOT, 0.24)
  } },
  // door and window of a small house below, bedroom windows above
  [TEX.HOUSE]: { bump: 1.5, stain: 0.14, grain: 0.04, facade: true, paint(t) {
    plaster(t, 226, 1.3)
    const put = (x, y, w, h, c, lift = 200) => t.rect(x * M, 1 - (y + h) * M, w * M, h * M, c, lift, WALL)
    put(0, 0, 6, 0.5, [112, 92, 82], 200)
    for (let i = 0; i < 20; i++) put(i * 0.3, 0, 0.02, 0.5, [70, 58, 52], 90)
    const door = (x, c) => {
      put(x - 0.08, 0, 1.06, 2.3, grey(228), 226)
      put(x, 0, 0.9, 2.2, c, 120)
      for (const [a, b] of [[0.12, 0.2], [0.12, 1.15]]) put(x + a, b, 0.66, 0.8, c.map((v) => Math.round(v * 0.76)), 70)
    }
    door(0.32, [108, 76, 52])
    windowAt(t, 1.55, 0.95, 1.15, 1.25, { cols: 2, grill: 7, frame: [222, 218, 208] })
    windowAt(t, 3.45, 0.9, 2.1, 1.35, { cols: 3, grill: 11, frame: [120, 84, 58] })
    for (let i = 0; i < 8; i++) put(3.5 + i * 0.26, 2.36, 0.18, 0.18, [48, 44, 42], 30)
    for (let i = 0; i < 4; i++) put(1.6 + i * 0.27, 2.36, 0.18, 0.18, [48, 44, 42], 30)
    windowAt(t, 0.6, 3.85, 1.7, 1.25, { cols: 3, grill: 9, frame: [222, 218, 208] })
    windowAt(t, 3.75, 3.85, 1.4, 1.25, { cols: 2, frame: [120, 84, 58] })
    louvre(t, 3.75, 5.14, 1.4, 0.3, [120, 84, 58])
    put(0, 2.94, 6, 0.1, grey(200), 235)
    t.rect(0, 1 - 0.9 * M, 1, 0.5 * M, 'rgba(80,72,60,0.12)')
    t.drips(24, SOOT, 0.32)
  } },
  // two shop fronts of 4.5 metres
  [TEX.SHOP]: { bump: 1.6, stain: 0.18, grain: 0.05, facade: true, paint(t) {
    const { rng } = t
    const [X, Y] = [1 / 9, 1 / 4.2]
    const put = (x, y, w, h, c, lift, gloss) => t.rect(x * X, 1 - (y + h) * Y, w * X, h * Y, c, lift, gloss)
    t.fill(grey(150), 170, WALL)
    // roller door with stickers and tags
    put(0.3, 0, 3.9, 3, grey(168), 120, WALL)
    for (let i = 0; i < 24; i++) put(0.3, i * 0.125, 3.9, 0.03, grey(96), 40, WALL)
    for (const c of ['#2d4b63', '#e4e3dc', '#3a3a3e']) t.scrawl(rng.range(0.6, 2) * X, 1 - rng.range(0.7, 1.9) * Y, 0.08, c)
    for (let i = 0; i < 7; i++) put(rng.range(0.4, 3.7), rng.range(0.9, 2.3), 0.3, 0.2, rng.pick([[222, 196, 60], [226, 226, 220], [60, 110, 160]]), 140, WALL)
    // glass front full of goods around the door
    const glass = (x, y, w, h) => put(x, y, w, h, [38, 44, 48], 60, GLASS)
    glass(4.75, 0.5, 1.2, 2.4)
    glass(7.25, 0.5, 1.5, 2.4)
    for (const [x, w] of [[4.8, 1.1], [7.3, 1.4]]) {
      for (let i = 0; i < 22; i++) put(x + rng.next() * (w - 0.3), 0.55 + rng.int(0, 2) * 0.7, rng.range(0.1, 0.28), rng.range(0.15, 0.6), rng.pick([[150, 62, 48], [66, 104, 132], [168, 138, 62], [70, 120, 74], [160, 156, 148], [120, 60, 84]]), 60, GLASS)
    }
    glass(6.15, 0.1, 0.9, 2.5)
    put(6.2, 1.1, 0.8, 0.06, grey(190), 200, WALL)
    put(4.75, 0, 1.2, 0.5, [128, 116, 104], 190, WALL)
    put(7.25, 0, 1.5, 0.5, [128, 116, 104], 190, WALL)
    for (const x of [0, 4.2, 8.86]) put(x, 0, x === 4.2 ? 0.5 : 0.28, 3.1, grey(188), 235, WALL)
    for (const x of [6, 7.08]) put(x, 0, 0.14, 3, grey(140), 210, WALL)
    put(0, 3, 9, 1.2, grey(172), 210, WALL)
    put(0, 2.98, 9, 0.08, grey(96), 90, WALL)
    put(0, 4.08, 9, 0.12, grey(200), 250, WALL)
    t.drips(20, SOOT, 0.35)
    put(0, 0, 9, 0.12, 'rgba(10,9,8,0.45)')
  } },
}

export function createTextures(size, detailed) {
  const [ctx, aux] = [0, 1].map(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    return canvas.getContext('2d', { willReadFrequently: true })
  })
  const cloudy = noiseField(11, 4, 5)
  const fine = noiseField(12, 64, 2)
  const pixels = size * size
  const color = new Uint8Array(pixels * 4 * TEX_COUNT)
  const normal = detailed ? new Uint8Array(pixels * 2 * TEX_COUNT) : null
  const height = new Float32Array(pixels)
  const last = size - 1
  for (let layer = 0; layer < TEX_COUNT; layer++) {
    const { paint, bump, stain = 0.2, grain = 0.06, facade } = painters[layer]
    for (const c of [ctx, aux]) {
      c.setTransform(size, 0, 0, size, 0, 0)
      c.globalAlpha = 1
    }
    paint(new Brush(ctx, aux, createRng(900 + layer)))
    const px = ctx.getImageData(0, 0, size, size).data
    const ax = aux.getImageData(0, 0, size, size).data
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x
        height[i] = ax[i * 4] / 255 + (cloudy[(y & 255) * NOISE + (x & 255)] * 0.18 + fine[(y & 255) * NOISE + (x & 255)] * grain * 1.6) * (ax[i * 4 + 1] === GLASS ? 0.08 : 1)
      }
    }
    // rows are flipped so the canvas top ends up at the top of the wall
    const k = bump * (size / 512)
    for (let y = 0; y < size; y++) {
      const row = (last - y) * size
      const up = ((y + last) % size) * size
      const down = ((y + 1) % size) * size
      for (let x = 0; x < size; x++) {
        const i = y * size + x
        const at = layer * pixels + row + x
        const n = (y & 255) * NOISE + (x & 255)
        const dx = (height[y * size + ((x + last) % size)] - height[y * size + ((x + 1) % size)]) * k
        const dy = (height[down + x] - height[up + x]) * k
        const glass = facade && ax[i * 4 + 1] > 200
        let f = glass ? 1 : 1 + cloudy[n] * stain * 1.5 + fine[n] * grain * 2
        // without a normal map the relief is painted in as light from above
        if (!detailed) f *= 1 + Math.max(-0.35, Math.min(0.3, dy * 0.5 - dx * 0.2))
        for (let c = 0; c < 3; c++) color[at * 4 + c] = Math.max(0, Math.min(255, px[i * 4 + c] * f))
        color[at * 4 + 3] = facade ? ax[i * 4 + 1] : Math.max(0, Math.min(255, ax[i * 4 + 1] * (1 + cloudy[n] * 0.8)))
        if (!normal) continue
        const inv = 127 / Math.sqrt(dx * dx + dy * dy + 1)
        normal[at * 2] = 128 + dx * inv
        normal[at * 2 + 1] = 128 + dy * inv
      }
    }
  }
  const make = (data, format, space) => {
    const tex = new THREE.DataArrayTexture(data, size, size, TEX_COUNT)
    tex.format = format
    tex.colorSpace = space
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.magFilter = THREE.LinearFilter
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.generateMipmaps = true
    tex.needsUpdate = true
    return tex
  }
  return { color: make(color, THREE.RGBAFormat, THREE.SRGBColorSpace), normal: normal && make(normal, THREE.RGFormat, THREE.NoColorSpace) }
}

// soft noise for clouds, puddles and grime: two scales in r and g
export function createNoiseTexture() {
  const [a, b] = [noiseField(21, 4, 6), noiseField(22, 8, 5)]
  const data = new Uint8Array(NOISE * NOISE * 4)
  for (let i = 0; i < NOISE * NOISE; i++) {
    data[i * 4] = Math.max(0, Math.min(255, (a[i] + 0.5) * 255))
    data[i * 4 + 1] = Math.max(0, Math.min(255, (b[i] + 0.5) * 255))
    data[i * 4 + 3] = 255
  }
  const tex = new THREE.DataTexture(data, NOISE, NOISE)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// distant skyline around the horizon: r coverage with depth, g window grid, b face brightness
export function createSkylineTexture() {
  const [w, h] = [2048, 512]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const rng = createRng(4711)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  for (let layer = 0; layer < 4; layer++) {
    const cover = [90, 140, 195, 255][layer]
    const slab = (x, y, bw, bh, lit) => {
      // the lit side and the shaded side of one tower
      for (const [ox, ww, shade] of [[0, bw * 0.62, 190], [bw * 0.62, bw * 0.38, 95]]) {
        ctx.fillStyle = `rgb(${cover},0,${shade})`
        ctx.fillRect(x + ox, y, ww, bh)
      }
      const [px, py] = [layer < 2 ? 4 : 6, layer < 2 ? 5 : 8]
      for (let wy = y + 5; wy < y + bh - 3; wy += py) {
        for (let wx = x + 2; wx < x + bw - 3; wx += px) {
          ctx.fillStyle = `rgb(${cover},${rng.chance(lit) ? rng.int(90, 255) : 20},${wx - x < bw * 0.62 ? 120 : 60})`
          ctx.fillRect(Math.round(wx), Math.round(wy), layer < 2 ? 2 : 3, layer < 2 ? 2 : 4)
        }
      }
    }
    let x = -20
    while (x < w) {
      const bw = rng.range(26, 84) * (0.7 + layer * 0.28)
      let bh = h * rng.range([0.4, 0.26, 0.16, 0.08][layer], [0.94, 0.62, 0.42, 0.24][layer])
      const lit = rng.range(0.05, 0.3)
      let [bx, bb] = [x, bw]
      let y = h
      // stepped crown, sometimes with a spire
      for (let step = rng.int(1, 3); step > 0; step--) {
        const part = step === 1 ? bh : bh * rng.range(0.5, 0.75)
        slab(bx, y - part, bb, part, lit)
        y -= part
        bh -= part
        const cut = bb * rng.range(0.1, 0.22)
        bx += cut
        bb -= cut * 2
        if (bh < 12) break
      }
      ctx.fillStyle = `rgb(${cover},0,120)`
      if (rng.chance(0.4)) ctx.fillRect(bx + bb / 2 - 1.5, y - rng.range(14, 60), 3, 62)
      if (rng.chance(0.2)) ctx.fillRect(bx + 4, y - 10, 12, 10)
      x += bw * rng.range(0.7, 1.15)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.generateMipmaps = false
  tex.minFilter = THREE.LinearFilter
  return tex
}
