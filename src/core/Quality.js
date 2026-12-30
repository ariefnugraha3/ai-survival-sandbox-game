import { Settings } from './SaveLoad.js'

// taps: shadow samples per pixel (0 = no sun shadow map), shadowEvery: frames between redraws of moving shadows (0 = scenery only)
// pixels: least and most megapixels drawn, simple: models without chamfers, blur: details below this many pixels are left out
// props: metres of sight per metre of size, reach: how far the city is drawn, sunStep: hours the sun moves at once
const PRESETS = {
  kentang: { radius: 1, texture: 256, detail: false, post: false, points: 1, lamps: 0, taps: 0, shadow: 512, shadowEvery: 0, anisotropy: 1, particles: 120, dust: 0, hudFps: 20, pixels: [0.2, 0.42], simple: true, blur: 2, props: 45, reach: 240, fog: 1.7, sunStep: 0.066, samples: 0, shafts: false },
  rendah: { radius: 1, texture: 256, detail: false, post: false, points: 2, lamps: 0, taps: 1, shadow: 1024, shadowEvery: 0, anisotropy: 2, particles: 200, dust: 110, hudFps: 24, pixels: [0.26, 0.68], simple: true, blur: 1.6, props: 65, reach: 340, fog: 1.25, sunStep: 0.044, samples: 0, shafts: false },
  sedang: { radius: 2, texture: 512, detail: true, post: true, points: 4, lamps: 4, taps: 4, shadow: 2048, shadowEvery: 3, anisotropy: 4, particles: 380, dust: 240, hudFps: 30, pixels: [0.45, 1.3], simple: false, blur: 1.1, props: 110, reach: 520, fog: 1, sunStep: 0.022, samples: 0, shafts: false },
  tinggi: { radius: 3, texture: 512, detail: true, post: true, points: 6, lamps: 8, taps: 9, shadow: 3072, shadowEvery: 1, anisotropy: 8, particles: 640, dust: 420, hudFps: 40, pixels: [0.6, 3.7], simple: false, blur: 1, props: 220, reach: 2000, fog: 0.85, sunStep: 0.022, samples: 4, shafts: true },
}
const TIERS = Object.keys(PRESETS)

function detect() {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return 'kentang'
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  // celeron, pentium and atom graphics, everything before 2015 and software rendering
  if (navigator.hardwareConcurrency <= 2 || /swiftshader|llvmpipe|basic render|software|GMA|UHD Graphics 60\d|\bHD Graphics( (50\d|[2-4]\d{3}|53\d\d))?(?! ?\d)|Radeon(\(TM\))? (HD|R[2-4])\b|Mali|Adreno/i.test(name)) return 'kentang'
  if (/RTX|GTX 1[0-9]{3}|RX [5-9]\d{3}|Apple M|Arc/i.test(name)) return 'tinggi'
  if (/Iris.*Xe|Radeon(\(TM\))? (6|7|8)\d{2}M|GTX|RX \d{3}/i.test(name)) return 'sedang'
  return 'rendah'
}

export const QUALITY_NAMES = ['auto', ...TIERS]
export const isAuto = () => !PRESETS[Settings.values.quality]
export const presetOf = (name) => ({ name, ...PRESETS[name] })

export function resolveQuality() {
  const { quality, learned } = Settings.values
  if (!isAuto()) return presetOf(quality)
  // an earlier session may have found out that this machine needs less
  const found = detect()
  return presetOf(PRESETS[learned] && TIERS.indexOf(learned) < TIERS.indexOf(found) ? learned : found)
}

const LATE = 21
// gpu ms that still leave room for a fight, of the 16.7 there are
const FULL = 11.5
const WINDOW = 45

// keeps the game at 60 frames: a busy gpu first gets cheaper edges, then fewer pixels,
// a busy processor or a resolution that cannot sink any further lowers the preset
export class Governor {
  constructor(renderer, { onEdges, onScale, onTier }) {
    this.renderer = renderer
    this.onEdges = onEdges
    this.onScale = onScale
    this.onTier = onTier
    const gl = (this.gl = renderer.getContext())
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    this.scale = 1
    this.clear()
  }

  clear() {
    this.frames = this.late = this.busy = this.drawn = this.draws = 0
    this.hold = 4
    this.strikes = this.full = 0
    // the city is still streaming in, that says nothing about the machine
    this.grace = 4
  }

  // the budget is in pixels, so a large screen costs no more than a small one
  limits({ pixels }) {
    const area = innerWidth * innerHeight * 1e-6
    this.max = Math.min(Math.max(1, devicePixelRatio), Math.sqrt(pixels[1] / area))
    this.min = Math.min(this.max, Math.sqrt(pixels[0] / area))
    this.scale = Math.min(this.max, Math.max(this.min, this.scale))
    this.renderer.setPixelRatio(this.scale)
  }

  reset(quality) {
    this.scale = 9
    this.limits(quality)
    this.clear()
  }

  begin() {
    if (!this.timer || this.query || this.frames % 9) return
    this.query = this.gl.createQuery()
    this.running = true
    this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.query)
  }

  end() {
    const { gl, timer } = this
    if (this.running) {
      this.running = false
      gl.endQuery(timer.TIME_ELAPSED_EXT)
    } else if (this.query && gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        this.drawn += gl.getQueryParameter(this.query, gl.QUERY_RESULT) * 1e-6
        this.draws++
      }
      gl.deleteQuery(this.query)
      this.query = null
    }
  }

  // ms since the last frame, cpu: how much of it our own code took
  sample(ms, cpu) {
    if (ms > 250) return
    this.frames++
    this.busy += cpu
    if (ms > LATE) this.late++
    if (this.frames < WINDOW) return
    const late = this.late / this.frames
    const busy = this.busy / this.frames
    const gpu = this.draws ? this.drawn / this.draws : null
    this.frames = this.late = this.busy = this.drawn = this.draws = 0
    this.hold--
    if (this.grace-- > 0) return
    // steps in before frames are lost
    this.full = gpu !== null && gpu > FULL ? this.full + 1 : 0
    if (this.full > 1 && (this.ease() || this.lower(0.93))) return
    if (late > 0.12) {
      // a browser that saves battery caps the rate itself, less work would not help
      if (busy < 8 && gpu !== null && gpu < 8) return
      const heavy = busy > 10 && (gpu === null || gpu < busy)
      if (!heavy && (this.ease() || this.lower(late > 0.5 ? 0.82 : 0.9))) return
      if (++this.strikes >= 3) {
        this.strikes = 0
        this.onTier()
      }
      return
    }
    this.strikes = 0
    if (late < 0.03 && this.hold <= 0 && this.scale < this.max - 0.01 && (gpu === null || gpu < 9)) {
      this.hold = 4
      this.apply(this.scale * 1.06)
    }
  }

  ease() {
    if (!this.onEdges()) return false
    this.hold = 14
    this.full = 0
    return true
  }

  lower(factor) {
    if (this.scale <= this.min + 0.01) return false
    this.hold = 14
    this.full = 0
    this.apply(this.scale * factor)
    return true
  }

  apply(scale) {
    this.scale = Math.min(this.max, Math.max(this.min, scale))
    this.renderer.setPixelRatio(this.scale)
    this.onScale()
  }
}

export const tierBelow = (name) => TIERS[TIERS.indexOf(name) - 1] ?? null
