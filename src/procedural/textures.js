import * as THREE from 'three'
import { createRng } from '../core/rng.js'
import { TEX, TEX_COUNT } from './GeoBuilder.js'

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
    g.addColorStop(0, rgb(color, alpha))
    g.addColorStop(1, rgb(color, 0))
    this.c.fillStyle = g
    this.c.fillRect(x, y, w, h)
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

const RED_BRICK = [[210, 170, 152], [200, 160, 142], [218, 178, 158], [192, 152, 136], [206, 172, 154]]
const M = 1 / 6

// a sash window with frame, sill and lintel; metres measured from the tile's lower left corner
function windowAt(t, x, y, w, h, { frame = 205, sill = 214, lintel = 200, cols = 1, rows = 2, bar = 0.05, deep = 40 } = {}) {
  const [px, py, pw, ph] = [x * M, 1 - (y + h) * M, w * M, h * M]
  t.rect(px - 0.1 * M, py - 0.3 * M, pw + 0.2 * M, 0.3 * M, grey(lintel), 225, WALL)
  t.rect(px - 0.16 * M, py + ph, pw + 0.32 * M, 0.13 * M, grey(sill), 250, WALL)
  t.drip(px - 0.14 * M, py + ph + 0.13 * M, 0.09 * M, 0.9 * M, SOOT, 0.32)
  t.drip(px + pw + 0.04 * M, py + ph + 0.13 * M, 0.09 * M, 0.7 * M, SOOT, 0.28)
  t.rect(px, py, pw, ph, grey(frame), 90, WALL)
  const b = bar * M
  const [gw, gh] = [(pw - b * (cols + 1)) / cols, (ph - b * (rows + 1)) / rows]
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [gx, gy] = [px + b + i * (gw + b), py + b + j * (gh + b)]
      t.rect(gx, gy, gw, gh, [34, 39, 43], deep, GLASS)
      const g = t.c.createLinearGradient(gx, gy, gx + gw, gy + gh)
      g.addColorStop(0, 'rgba(8,10,12,0.7)')
      g.addColorStop(1, 'rgba(70,78,84,0.35)')
      t.c.fillStyle = g
      t.c.fillRect(gx, gy, gw, gh)
    }
  }
  // the reveal throws a shadow over the top of the glass
  const g = t.c.createLinearGradient(0, py, 0, py + ph * 0.25)
  g.addColorStop(0, 'rgba(0,0,0,0.55)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  t.c.fillStyle = g
  t.c.fillRect(px, py, pw, ph * 0.25)
}

const SIGN_LIST = [
  ['LAUNDROMAT', '#1d3f6e', '#f2efe6'], ['PAWN SHOP', '#c9a21c', '#1c1812'], ['DINER 24H', '#8c1c1c', '#f7e9c8'], ['HARDWARE', '#2c4a34', '#f0e6c4'],
  ['PIZZA SLICE', '#f0e7d2', '#a02418'], ['LIQUOR', '#1b1b1f', '#e4b53a'], ['BARBER', '#e9e6df', '#22355c'], ['NOODLES', '#a3281c', '#ffe08a'],
  ['ELECTRONICS', '#23262b', '#7ad0e8'], ['GROCERY', '#2f6b3c', '#f4f1e4'], ['HOTEL', '#3a1f2b', '#f2c9a0'], ['AUTO PARTS', '#d86f1c', '#16130f'],
  ['PHARMACY', '#e8ece9', '#1f6b52'], ['CHECK CASHING', '#e2c21f', '#8c1a14'], ['WARUNG BAJA', '#54301c', '#f3dcae'], ['BAR', '#141216', '#e0483a'],
]
const BOARD_LIST = [
  ['VOLTA', 'isi ulang hidupmu', '#12243a', '#f0b429'], ['SCRAP COLA', 'rasa besi asli', '#8e1a16', '#f4e6cc'], ['SHIFT CITY', 'kota yang tak pernah diam', '#d6cbb4', '#1f2a33'], ['NOVA MOTORS', 'jalan terus', '#20242a', '#d8dde0'],
  ['RUIN FM 98.7', 'satu-satunya yang mengudara', '#e0a81e', '#1b1712'], ['HYDRA', 'air bersih, mungkin', '#19586e', '#e4f1f2'], ['IRONWORKS', 'kami masih produksi', '#5c2f1c', '#ecd2a4'], ['ZONA PATROLI', 'matikan senter anda', '#c9c4b6', '#a01c14'],
]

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
  [TEX.BRICK]: { bump: 1.2, stain: 0.14, grain: 0.05, facade: true, paint(t) {
    t.bricks(36, 12, RED_BRICK, [186, 166, 154])
    t.drips(14, SOOT, 0.3)
    t.blots(6, SOOT, 0.08, 0.22, 0.2)
  } },
  [TEX.GRAFFITI]: { bump: 1.1, stain: 0.14, grain: 0.05, facade: true, paint(t) {
    const { rng } = t
    t.bricks(72, 24, RED_BRICK, [186, 166, 154])
    t.c.globalAlpha = 0.88
    // faded painted advert, tags and torn posters
    t.rect(0.05, 0.12, 0.52, 0.3, 'rgba(206,206,200,0.55)')
    t.text('SHIFT', 0.31, 0.24, 0.15, 'rgba(62,62,66,0.75)', '900', 'center', 0.48)
    t.text('MATIKAN SENTER', 0.31, 0.36, 0.05, 'rgba(62,62,66,0.7)', '700', 'center', 0.46)
    for (const color of ['#c8c8cc', '#5a5f68', '#8fa3ad', '#24262a', '#b9b9b9', '#3c5f7a', '#777c80']) t.scrawl(rng.range(0, 0.72), rng.range(0.62, 0.92), rng.range(0.06, 0.13), color)
    for (let i = 0; i < 9; i++) {
      const x = 0.62 + (i % 3) * 0.11
      const y = 0.52 + Math.floor(i / 3) * 0.13
      if (rng.chance(0.25)) continue
      t.rect(x, y, 0.095, 0.115, grey(rng.int(150, 215)), 190, WALL)
      t.rect(x + 0.012, y + 0.014, 0.07, 0.03, grey(rng.int(30, 90)))
      for (let k = 0; k < 3; k++) t.rect(x + 0.012, y + 0.056 + k * 0.015, rng.range(0.03, 0.07), 0.006, grey(90))
    }
    t.c.globalAlpha = 1
    t.drips(12, SOOT, 0.35)
  } },
  [TEX.TENEMENT]: { bump: 1.5, stain: 0.12, grain: 0.04, facade: true, paint(t) {
    t.bricks(72, 24, RED_BRICK, [186, 166, 154])
    for (const x of [0, 3]) {
      for (const y of [0, 3]) {
        windowAt(t, x + 0.42, y + 0.85, 0.92, 1.6)
        windowAt(t, x + 1.66, y + 0.85, 0.92, 1.6)
      }
    }
    t.drips(18, SOOT, 0.22)
  } },
  [TEX.STONE]: { bump: 1.4, stain: 0.13, grain: 0.04, facade: true, paint(t) {
    const { rng } = t
    t.fill('rgb(206,190,166)', 170, WALL)
    for (let j = 0; j < 12; j++) {
      for (let i = 0; i < 6; i++) {
        const k = rng.range(0.9, 1.06)
        t.rect((i + (j % 2) / 2) / 6, j / 12, 1 / 6 - 0.004, 1 / 12 - 0.004, [206 * k, 190 * k, 166 * k].map((v) => Math.min(255, Math.round(v))), 180, WALL)
      }
      t.rect(0, (j + 1) / 12 - 0.004, 1, 0.004, [150, 136, 116], 60, WALL)
    }
    for (const x of [0, 3]) {
      for (const y of [0, 3]) windowAt(t, x + 0.75, y + 0.7, 1.5, 1.9, { cols: 2, rows: 2, frame: 96, sill: 206, lintel: 190 })
      // pilasters between the bays
      t.rect((x + 2.78) * M, 0, 0.44 * M, 1, 'rgb(216,200,176)', 240, WALL)
      t.rect((x + 2.78) * M, 0, 0.03 * M, 1, 'rgb(130,118,100)')
    }
    t.rect(0, 0, 0.22 * M, 1, 'rgb(216,200,176)', 240, WALL)
    t.drips(24, SOOT, 0.3)
  } },
  [TEX.OFFICE]: { bump: 1.4, stain: 0.14, grain: 0.04, facade: true, paint(t) {
    t.fill('rgb(150,140,130)', 200, WALL)
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 4; x++) {
        const [px, py] = [x / 4 + 0.014, y / 2 + 0.1]
        t.rect(px, py, 0.222, 0.36, [30, 37, 42], 60, GLASS)
        t.rect(px, py + 0.17, 0.222, 0.008, grey(120), 160, WALL)
        t.rect(px, py, 0.222, 0.05, 'rgba(0,0,0,0.4)')
      }
      t.rect(0, y / 2, 1, 0.016, grey(196), 240, WALL)
      t.rect(0, y / 2 + 0.082, 1, 0.012, grey(90), 90, WALL)
    }
    t.drips(12, SOOT, 0.2)
  } },
  [TEX.FACTORY]: { bump: 1.5, stain: 0.14, grain: 0.04, facade: true, paint(t) {
    const { rng } = t
    t.bricks(72, 24, RED_BRICK, [186, 166, 154])
    for (const x of [0, 3]) {
      for (const y of [0, 3]) {
        windowAt(t, x + 0.45, y + 0.6, 2.1, 1.9, { cols: 5, rows: 4, bar: 0.035, frame: 84, sill: 190, lintel: 176 })
        // missing and painted panes
        for (let k = 0; k < 5; k++) {
          const [i, j] = [rng.int(0, 4), rng.int(0, 3)]
          t.rect((x + 0.5 + i * 0.415) * M, 1 - (y + 0.65 + (j + 1) * 0.465) * M, 0.36 * M, 0.42 * M, rng.chance(0.5) ? [10, 10, 11] : [120, 132, 128], 60, rng.chance(0.5) ? WALL : GLASS)
        }
      }
    }
    t.drips(26, SOOT, 0.34)
  } },
  [TEX.SHOP]: { bump: 1.6, stain: 0.2, grain: 0.06, facade: true, paint(t) {
    const { rng } = t
    const X = 1 / 12
    const Y = 1 / 4.2
    const put = (x, y, w, h, c, lift, gloss) => t.rect(x * X, 1 - (y + h) * Y, w * X, h * Y, c, lift, gloss)
    t.fill(grey(96), 170, WALL)
    const goods = (x, w) => {
      for (let i = 0; i < 26; i++) {
        const h = rng.range(0.15, 0.75)
        put(x + rng.next() * (w - 0.35), 0.62 + rng.int(0, 2) * 0.72, rng.range(0.12, 0.34), h, rng.pick([[92, 58, 44], [66, 74, 82], [104, 92, 70], [58, 66, 52], [88, 50, 46], [120, 112, 98], [50, 48, 50]]), 60, GLASS)
      }
    }
    const glass = (x, y, w, h) => put(x, y, w, h, [38, 42, 45], 60, GLASS)
    // first shop: two display windows around a recessed door
    glass(0.25, 0.6, 2.1, 2.3)
    goods(0.3, 2)
    glass(3.65, 0.6, 2.1, 2.3)
    goods(3.7, 2)
    put(2.5, 0, 1, 2.9, grey(44), 40, WALL)
    glass(2.62, 0.3, 0.76, 2.1)
    put(2.66, 1.1, 0.68, 0.06, grey(170), 200, WALL)
    for (const x of [0.15, 2.35, 3.55, 5.72]) put(x, 0, 0.13, 3.1, grey(128), 230, WALL)
    put(0.25, 0, 2.1, 0.55, [74, 66, 58], 190, WALL)
    put(3.65, 0, 2.1, 0.55, [74, 66, 58], 190, WALL)
    // second shop: rolled shutter with tags, narrow door, one boarded window
    put(6.2, 0, 2.7, 3, grey(132), 120, WALL)
    for (let i = 0; i < 24; i++) put(6.2, i * 0.125, 2.7, 0.03, grey(78), 40, WALL)
    for (const c of ['#2d4b63', '#9b9ba0', '#3a3a3e']) t.scrawl(rng.range(6.3, 7) * X, 1 - rng.range(0.7, 1.9) * Y, 0.07, c)
    put(9.2, 0, 0.95, 2.5, [66, 74, 70], 90, WALL)
    glass(9.36, 1.4, 0.62, 0.85)
    put(10.4, 0.6, 1.4, 2.2, [150, 128, 98], 200, WALL)
    for (let i = 0; i < 5; i++) put(10.4, 0.6 + i * 0.44, 1.4, 0.03, [70, 56, 40], 40, WALL)
    for (const x of [6.05, 9, 10.22, 11.84]) put(x, 0, 0.14, 3.1, grey(118), 230, WALL)
    // fascia
    put(0, 3.1, 12, 1.1, grey(70), 210, WALL)
    put(0, 3.05, 12, 0.08, grey(150), 250, WALL)
    put(0, 4.1, 12, 0.1, grey(150), 250, WALL)
    t.drips(20, SOOT, 0.35)
    put(0, 0, 12, 0.14, 'rgba(10,9,8,0.5)')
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
