import * as THREE from 'three'
import { createRng } from '../core/rng.js'
import { TEX, TEX_COUNT } from './GeoBuilder.js'

const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`

function tools(ctx, n, rng) {
  const wrap = (x, y, r, fn) => {
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) if (x + ox > -r && x + ox < n + r && y + oy > -r && y + oy < n + r) fn(x + ox, y + oy)
  }
  return {
    fill(v) {
      ctx.fillStyle = typeof v === 'number' ? grey(v) : v
      ctx.fillRect(0, 0, n, n)
    },
    rect(x, y, w, h, c) {
      ctx.fillStyle = c
      ctx.fillRect(x * n, y * n, w * n, h * n)
    },
    speckle(count, strength, len = 1) {
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = rng.chance(0.5) ? grey(0, rng.next() * strength) : grey(255, rng.next() * strength)
        ctx.fillRect(rng.next() * n, rng.next() * n, 1 + rng.next() * len, 1)
      }
    },
    blots(count, color, min, max, alpha) {
      for (let i = 0; i < count; i++) {
        const r = rng.range(min, max) * n
        wrap(rng.next() * n, rng.next() * n, r, (x, y) => {
          const g = ctx.createRadialGradient(x, y, 0, x, y, r)
          g.addColorStop(0, `rgba(${color},${alpha})`)
          g.addColorStop(1, `rgba(${color},0)`)
          ctx.fillStyle = g
          ctx.fillRect(x - r, y - r, r * 2, r * 2)
        })
      }
    },
    drips(count, color, alpha) {
      for (let i = 0; i < count; i++) {
        const x = rng.next() * n
        const y = rng.next() * n * 0.5
        const h = rng.range(0.15, 0.5) * n
        const g = ctx.createLinearGradient(0, y, 0, y + h)
        g.addColorStop(0, `rgba(${color},${alpha})`)
        g.addColorStop(1, `rgba(${color},0)`)
        ctx.fillStyle = g
        ctx.fillRect(x, y, rng.range(0.006, 0.03) * n, h)
      }
    },
    seam(x, y, w, h) {
      ctx.fillStyle = grey(28)
      ctx.fillRect(x * n, y * n, Math.max(2, w * n), Math.max(2, h * n))
      ctx.fillStyle = grey(235, 0.35)
      ctx.fillRect(x * n + (w < h ? Math.max(2, w * n) : 0), y * n + (h < w ? Math.max(2, h * n) : 0), Math.max(1, w * n * (w < h ? 0.5 : 1)), Math.max(1, h * n * (h < w ? 0.5 : 1)))
    },
    rivets(points, r = 0.011) {
      for (const [x, y] of points) {
        ctx.fillStyle = grey(40)
        ctx.beginPath()
        ctx.arc(x * n + 1, y * n + 1, r * n * 1.25, 0, 7)
        ctx.fill()
        ctx.fillStyle = grey(225)
        ctx.beginPath()
        ctx.arc(x * n, y * n, r * n, 0, 7)
        ctx.fill()
      }
    },
  }
}

const RUST = '132,66,30'
const painters = {
  [TEX.PANEL](t, rng) {
    t.fill(178)
    t.speckle(5000, 0.09, 18)
    for (const [x, y, w, h] of [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 1, 0.5]]) {
      t.rect(x, y, w, h, grey(rng.int(120, 230), 0.16))
      t.seam(x, y, w, 0.007)
      t.seam(x, y, 0.007, h)
      t.rivets([[x + 0.04, y + 0.045], [x + w - 0.035, y + 0.045], [x + 0.04, y + h - 0.035], [x + w - 0.035, y + h - 0.035]])
    }
    t.rect(0.1, 0.62, 0.3, 0.2, grey(70, 0.7))
    for (let i = 0; i < 6; i++) t.rect(0.115, 0.637 + i * 0.03, 0.27, 0.012, grey(18, 0.9))
    t.blots(10, RUST, 0.03, 0.13, 0.4)
    t.drips(16, RUST, 0.42)
    t.drips(10, '20,20,22', 0.4)
  },
  [TEX.FLOOR](t, rng, ctx, n) {
    t.fill(140)
    t.speckle(7000, 0.12, 4)
    for (const [x, y] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
      t.rect(x, y, 0.5, 0.5, grey(rng.int(60, 210), 0.14))
      ctx.fillStyle = grey(225, 0.16)
      for (let j = 0; j < 8; j++) {
        for (let i = 0; i < 8; i++) {
          ctx.save()
          ctx.translate((x + 0.031 + i * 0.0625) * n, (y + 0.031 + j * 0.0625) * n)
          ctx.rotate((i + j) % 2 ? 0.8 : -0.8)
          ctx.fillRect(-0.017 * n, -0.005 * n, 0.034 * n, 0.01 * n)
          ctx.restore()
        }
      }
      t.seam(x, y, 0.5, 0.006)
      t.seam(x, y, 0.006, 0.5)
    }
    t.blots(14, '20,20,22', 0.05, 0.24, 0.17)
    t.blots(5, RUST, 0.03, 0.1, 0.25)
  },
  [TEX.CONCRETE](t) {
    t.fill(158)
    t.speckle(12000, 0.14, 2)
    t.blots(26, '60,60,62', 0.04, 0.2, 0.22)
    t.blots(14, '225,225,220', 0.03, 0.14, 0.14)
    t.seam(0, 0, 1, 0.005)
    t.drips(10, '18,18,20', 0.35)
  },
  [TEX.RUST](t) {
    t.fill('rgb(150,120,100)')
    t.speckle(9000, 0.16, 5)
    t.blots(34, RUST, 0.03, 0.16, 0.5)
    t.blots(18, '52,28,18', 0.02, 0.09, 0.5)
    t.seam(0, 0, 1, 0.006)
    t.rivets([[0.06, 0.06], [0.31, 0.06], [0.56, 0.06], [0.81, 0.06], [0.06, 0.56], [0.31, 0.56], [0.56, 0.56], [0.81, 0.56]])
  },
  [TEX.HAZARD](t, rng, ctx, n) {
    t.fill('rgb(214,158,32)')
    ctx.fillStyle = 'rgb(26,25,24)'
    for (let i = -4; i < 8; i++) {
      ctx.beginPath()
      const x = (i * n) / 4
      ctx.moveTo(x, 0)
      ctx.lineTo(x + n / 8, 0)
      ctx.lineTo(x + n / 8 + n, n)
      ctx.lineTo(x + n, n)
      ctx.fill()
    }
    t.speckle(5000, 0.2, 7)
    t.blots(16, '70,62,54', 0.03, 0.12, 0.5)
  },
  [TEX.PIPE](t) {
    t.fill(188)
    t.speckle(5000, 0.12, 34)
    t.blots(9, RUST, 0.03, 0.12, 0.42)
    t.blots(9, '26,26,28', 0.03, 0.12, 0.35)
    t.seam(0, 0.5, 1, 0.006)
  },
  [TEX.TECH](t, rng) {
    t.fill(96)
    t.speckle(3000, 0.12, 8)
    for (let i = 0; i < 26; i++) {
      const [x, y, w, h] = [rng.int(0, 13) / 16, rng.int(0, 13) / 16, rng.int(1, 4) / 16, rng.int(1, 3) / 16]
      t.rect(x, y, w, h, grey(30))
      t.rect(x + 0.006, y + 0.006, w - 0.014, h - 0.014, grey(rng.int(90, 190)))
      if (rng.chance(0.4)) for (let k = 0; k < 4; k++) t.rect(x + 0.014, y + 0.012 + k * 0.012, w - 0.03, 0.005, grey(26))
    }
    for (let i = 0; i < 14; i++) t.rect(rng.next(), rng.next(), 0.014, 0.014, rng.pick(['#ff5a3a', '#ffd23a', '#5affc0', '#ffffff']))
    t.blots(6, RUST, 0.03, 0.1, 0.3)
  },
  [TEX.CONTAINER](t, rng, ctx, n) {
    t.fill(190)
    for (let i = 0; i < 12; i++) {
      const g = ctx.createLinearGradient((i / 12) * n, 0, ((i + 1) / 12) * n, 0)
      g.addColorStop(0, grey(80))
      g.addColorStop(0.25, grey(215))
      g.addColorStop(0.55, grey(205))
      g.addColorStop(0.8, grey(70))
      g.addColorStop(1, grey(80))
      ctx.fillStyle = g
      ctx.fillRect((i / 12) * n, 0, n / 12 + 1, n)
    }
    t.speckle(3000, 0.1, 5)
    t.blots(12, RUST, 0.02, 0.1, 0.5)
    t.drips(16, RUST, 0.5)
  },
  [TEX.GRATE](t, rng, ctx, n) {
    t.fill(18)
    ctx.fillStyle = grey(175)
    for (let i = 0; i < 16; i++) {
      ctx.fillRect((i / 16) * n, 0, n * 0.018, n)
      if (i % 2 === 0) ctx.fillRect(0, (i / 16) * n, n, n * 0.024)
    }
    t.speckle(3000, 0.18, 3)
    t.blots(8, RUST, 0.03, 0.12, 0.35)
  },
  [TEX.PLATE](t) {
    t.fill(216)
    t.speckle(2600, 0.08, 12)
    t.seam(0, 0, 1, 0.005)
    t.seam(0, 0, 0.005, 1)
    t.blots(6, '110,110,114', 0.02, 0.1, 0.3)
  },
  [TEX.WINDOWS](t, rng) {
    t.fill(34)
    t.speckle(3000, 0.1, 5)
    for (let j = 0; j < 6; j++) {
      t.rect(0, j / 6, 1, 0.02, grey(64))
      for (let i = 0; i < 8; i++) {
        const lit = rng.chance(0.24)
        t.rect(i / 8 + 0.02, j / 6 + 0.045, 0.085, 0.09, lit ? `rgb(255,${rng.int(205, 255)},${rng.int(170, 240)})` : grey(rng.int(8, 20)))
        if (lit) t.rect(i / 8 + 0.06, j / 6 + 0.045, 0.006, 0.09, grey(30))
      }
    }
  },
  [TEX.RUBBER](t) {
    t.fill(120)
    t.speckle(6000, 0.08, 3)
    for (let i = 0; i < 8; i++) t.seam(0, i / 8, 1, 0.012)
  },
  [TEX.SCREEN](t, rng) {
    t.fill(120)
    for (let j = 0; j < 24; j++) {
      let x = rng.next() * 0.1
      while (x < 1) {
        const w = rng.range(0.02, 0.14)
        t.rect(x, j / 24 + 0.008, w, 0.02, grey(rng.int(150, 255)))
        x += w + rng.range(0.01, 0.06)
      }
    }
  },
}

export function createTextureArray(size) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const data = new Uint8Array(size * size * 4 * TEX_COUNT)
  for (let layer = 0; layer < TEX_COUNT; layer++) {
    const rng = createRng(900 + layer)
    painters[layer](tools(ctx, size, rng), rng, ctx, size)
    const px = ctx.getImageData(0, 0, size, size).data
    const base = layer * size * size * 4
    for (let i = 0; i < px.length; i += 4) {
      data[base + i] = px[i]
      data[base + i + 1] = px[i + 1]
      data[base + i + 2] = px[i + 2]
      // alpha doubles as height and gloss
      data[base + i + 3] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8
    }
  }
  const tex = new THREE.DataArrayTexture(data, size, size, TEX_COUNT)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// distant megastructure wrapped around the horizon; alpha marks lit windows
export function createSkylineTexture() {
  const [w, h] = [2048, 512]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const rng = createRng(4711)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  for (let layer = 0; layer < 3; layer++) {
    const tone = [20, 38, 66][layer]
    let x = 0
    while (x < w) {
      const bw = rng.range(30, 130) * (0.7 + layer * 0.35)
      const bh = h * rng.range([0.45, 0.3, 0.16][layer], [0.95, 0.62, 0.36][layer])
      ctx.fillStyle = `rgb(${tone},0,0)`
      ctx.fillRect(x, h - bh, bw, bh)
      if (rng.chance(0.5)) ctx.fillRect(x + bw * 0.4, h - bh - rng.range(10, 60), 4, 70)
      if (rng.chance(0.3)) ctx.fillRect(x - 30, h - bh * rng.range(0.4, 0.8), bw + 90, 7)
      // windows sit on a regular grid per tower, mostly dark, with a few busy floors
      const [px, py] = [rng.int(6, 9), rng.int(8, 13)]
      const lit = rng.chance(0.35) ? 0 : rng.range(0.01, 0.07)
      for (let wy = h - bh + 6; wy < h - 20; wy += py) {
        const busy = rng.chance(0.07) ? 0.45 : lit
        for (let wx = x + 4; wx < x + bw - 5; wx += px) {
          if (!rng.chance(busy)) continue
          ctx.fillStyle = `rgb(${tone},${rng.int(40, 190)},0)`
          ctx.fillRect(Math.round(wx), Math.round(wy), 2, 3)
        }
      }
      x += bw * rng.range(0.6, 1.2)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.generateMipmaps = false
  tex.minFilter = THREE.LinearFilter
  return tex
}
