import { Settings } from './SaveLoad.js'

// taps: shadow samples per pixel, shadowEvery: frames between redraws of moving shadows (0 = scenery only)
const PRESETS = {
  rendah: { radius: 1, texture: 256, detail: false, post: false, points: 2, lamps: 0, taps: 1, shadow: 1024, shadowEvery: 0, anisotropy: 2, particles: 200, dust: 110, hudFps: 24, minScale: 0.5, maxScale: 0.8, antialias: false, samples: 0, shafts: false, fog: 1.25 },
  sedang: { radius: 2, texture: 512, detail: true, post: true, points: 4, lamps: 4, taps: 4, shadow: 2048, shadowEvery: 3, anisotropy: 4, particles: 380, dust: 240, hudFps: 30, minScale: 0.55, maxScale: 1, antialias: false, samples: 0, shafts: false, fog: 1 },
  tinggi: { radius: 3, texture: 512, detail: true, post: true, points: 6, lamps: 8, taps: 9, shadow: 3072, shadowEvery: 1, anisotropy: 8, particles: 640, dust: 420, hudFps: 40, minScale: 0.7, maxScale: 1.5, antialias: false, samples: 4, shafts: true, fog: 0.85 },
}

function detect() {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return 'rendah'
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  if (/swiftshader|llvmpipe|basic render|software|GMA|HD Graphics( \d{3,4})?\b(?!.*Xe)/i.test(name)) return 'rendah'
  if (/RTX|GTX 1[0-9]{3}|RX [5-9]\d{3}|Apple M|Arc/i.test(name)) return 'tinggi'
  return 'sedang'
}

export const QUALITY_NAMES = ['auto', ...Object.keys(PRESETS)]

export function resolveQuality() {
  const wanted = Settings.values.quality
  const name = PRESETS[wanted] ? wanted : detect()
  return { name, ...PRESETS[name] }
}

// trades resolution for frame rate and creeps back up when there is headroom
export class DynamicResolution {
  constructor(renderer, quality, onChange) {
    this.renderer = renderer
    this.min = quality.minScale
    this.max = Math.min(quality.maxScale, Math.max(devicePixelRatio, quality.maxScale <= 1 ? quality.maxScale : 1))
    this.scale = this.max
    this.onChange = onChange
    this.sum = 0
    this.frames = 0
    this.hold = 0
    renderer.setPixelRatio(this.scale)
  }

  sample(ms) {
    if (ms > 250) return
    this.sum += ms
    if (++this.frames < 40) return
    const avg = this.sum / this.frames
    this.sum = this.frames = 0
    this.average = avg
    this.hold--
    let next = this.scale
    if (avg > 21) {
      next = Math.max(this.min, this.scale - (avg > 30 ? 0.15 : 0.08))
      this.hold = 14
    } else if (avg < 17.4 && this.hold <= 0) {
      next = Math.min(this.max, this.scale + 0.05)
      this.hold = 4
    }
    if (Math.abs(next - this.scale) < 0.01) return
    this.scale = next
    this.renderer.setPixelRatio(next)
    this.onChange()
  }
}
