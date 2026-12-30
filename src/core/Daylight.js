import * as THREE from 'three'
import { shared } from '../procedural/materials.js'

// sixteen real minutes per day, the game opens in the late afternoon
const DAY = 960
const START = 16.2
const TILT = 0.42

// hour, sun or moon light, sky light, ground light, zenith, horizon, glow around the sun, lamps, lit windows, exposure
const KEYS = [
  [0, [0.1, 0.13, 0.2], [0.075, 0.09, 0.13], [0.04, 0.042, 0.05], [0.006, 0.009, 0.022], [0.05, 0.047, 0.05], [0.02, 0.025, 0.04], 1, 0.26, 1.25],
  [4.6, [0.08, 0.1, 0.16], [0.08, 0.095, 0.14], [0.042, 0.044, 0.052], [0.01, 0.015, 0.036], [0.075, 0.066, 0.068], [0.05, 0.03, 0.03], 1, 0.2, 1.25],
  [5.6, [0, 0, 0], [0.2, 0.22, 0.3], [0.1, 0.095, 0.1], [0.05, 0.075, 0.16], [0.38, 0.27, 0.23], [0.6, 0.3, 0.16], 0.8, 0.22, 1.2],
  [6.6, [1.7, 0.95, 0.5], [0.4, 0.42, 0.5], [0.2, 0.18, 0.16], [0.13, 0.2, 0.36], [0.76, 0.56, 0.42], [1.3, 0.7, 0.34], 0.1, 0.16, 1.1],
  [8.5, [3, 2.45, 1.8], [0.62, 0.68, 0.76], [0.3, 0.28, 0.25], [0.2, 0.32, 0.54], [0.8, 0.79, 0.74], [1, 0.8, 0.52], 0, 0.05, 0.9],
  [13, [3.5, 3.15, 2.7], [0.7, 0.78, 0.88], [0.34, 0.32, 0.29], [0.2, 0.36, 0.62], [0.82, 0.86, 0.87], [0.8, 0.72, 0.56], 0, 0.04, 0.82],
  [16.2, [3.5, 2.65, 1.7], [0.62, 0.65, 0.7], [0.32, 0.28, 0.23], [0.2, 0.31, 0.5], [0.92, 0.78, 0.58], [1.3, 0.92, 0.5], 0, 0.06, 0.92],
  [17.6, [2.9, 1.5, 0.66], [0.48, 0.47, 0.5], [0.25, 0.2, 0.16], [0.15, 0.2, 0.36], [0.98, 0.62, 0.36], [1.7, 0.85, 0.34], 0.12, 0.14, 1.08],
  [18.5, [0.9, 0.34, 0.12], [0.27, 0.25, 0.32], [0.13, 0.1, 0.1], [0.07, 0.085, 0.2], [0.6, 0.31, 0.22], [1.1, 0.42, 0.18], 0.75, 0.3, 1.2],
  [19.3, [0, 0, 0], [0.14, 0.145, 0.21], [0.07, 0.062, 0.068], [0.022, 0.03, 0.08], [0.2, 0.13, 0.13], [0.3, 0.13, 0.09], 1, 0.36, 1.25],
  [20.6, [0.09, 0.115, 0.18], [0.08, 0.095, 0.14], [0.043, 0.044, 0.052], [0.008, 0.012, 0.03], [0.062, 0.052, 0.054], [0.02, 0.025, 0.04], 1, 0.34, 1.25],
  [24, [0.1, 0.13, 0.2], [0.075, 0.09, 0.13], [0.04, 0.042, 0.05], [0.006, 0.009, 0.022], [0.05, 0.047, 0.05], [0.02, 0.025, 0.04], 1, 0.26, 1.25],
]
const MOON = new THREE.Vector3(-0.45, 0.72, 0.36).normalize()
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export class Daylight {
  constructor() {
    this.dir = shared.uSunDir.value
    this.lamps = 0
    this.step = 0.022
  }

  hourAt(time) {
    return (START + (time / DAY) * 24) % 24
  }

  update(time) {
    // the sun moves in small steps so the shadow map can rest in between
    const hour = Math.floor(this.hourAt(time) / this.step) * this.step
    this.hour = hour
    let i = 1
    while (KEYS[i][0] < hour) i++
    const [a, b] = [KEYS[i - 1], KEYS[i]]
    const t = (hour - a[0]) / (b[0] - a[0])
    const put = (uniform, k) => uniform.value.setRGB(...[0, 1, 2].map((c) => a[k][c] + (b[k][c] - a[k][c]) * t))
    put(shared.uSunColor, 1)
    put(shared.uSky, 2)
    put(shared.uGround, 3)
    put(shared.uZenith, 4)
    put(shared.uHorizon, 5)
    put(shared.uGlow, 6)
    const mix = (k) => a[k] + (b[k] - a[k]) * t
    this.lamps = mix(7)
    shared.uLit.value = mix(8)
    this.exposure = mix(9)
    this.night = Math.max(smooth(18.4, 20.4, hour), 1 - smooth(4.4, 6.2, hour))
    shared.uStars.value = this.night
    if (hour > 5.6 && hour < 19.3) {
      const arc = ((hour - 5.4) / 13.4) * Math.PI
      this.dir.set(Math.cos(arc), Math.sin(arc) * 0.92 + 0.06, TILT).normalize()
    } else this.dir.copy(MOON)
  }

  get clock() {
    const h = Math.floor(this.hour)
    return `${String(h).padStart(2, '0')}:${String(Math.floor(((this.hour - h) * 60) / 5) * 5).padStart(2, '0')}`
  }
}
