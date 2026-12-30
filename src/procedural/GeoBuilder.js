export const TEX = {
  PANEL: 0, FLOOR: 1, CONCRETE: 2, RUST: 3, HAZARD: 4, PIPE: 5, TECH: 6,
  CONTAINER: 7, GRATE: 8, PLATE: 9, WINDOWS: 10, RUBBER: 11, SCREEN: 12,
}
export const TEX_COUNT = 13
export const LIGHT_RANGE = 4

// l layer, c tint, e emissive, g gloss, k metres per texture tile
export const style = (l, c = [1, 1, 1], e = 0, g = 0.4, k = 3) => ({ l, c, e, g, k })
export const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f]

const FACES = [
  { u: [0, 0, -1], v: [0, 1, 0], o: (b) => [b[3], b[1], b[5]], s: (b) => [b[5] - b[2], b[4] - b[1]] },
  { u: [0, 0, 1], v: [0, 1, 0], o: (b) => [b[0], b[1], b[2]], s: (b) => [b[5] - b[2], b[4] - b[1]] },
  { u: [1, 0, 0], v: [0, 0, -1], o: (b) => [b[0], b[4], b[5]], s: (b) => [b[3] - b[0], b[5] - b[2]] },
  { u: [1, 0, 0], v: [0, 0, 1], o: (b) => [b[0], b[1], b[2]], s: (b) => [b[3] - b[0], b[5] - b[2]] },
  { u: [1, 0, 0], v: [0, 1, 0], o: (b) => [b[0], b[1], b[5]], s: (b) => [b[3] - b[0], b[4] - b[1]] },
  { u: [-1, 0, 0], v: [0, 1, 0], o: (b) => [b[3], b[1], b[2]], s: (b) => [b[3] - b[0], b[4] - b[1]] },
]
const DOWN = 3

export class GeoBuilder {
  constructor() {
    this.pos = []
    this.nor = []
    this.uv = []
    this.col = []
    this.mat = []
    this.idx = []
  }

  get count() {
    return this.pos.length / 3
  }

  vert(x, y, z, nx, ny, nz, u, v, s) {
    this.pos.push(x, y, z)
    this.nor.push(nx, ny, nz)
    this.uv.push(u, v)
    this.col.push(s.c[0], s.c[1], s.c[2], 1)
    this.mat.push(s.l, Math.min(255, s.e * 16), s.g * 255, 0)
  }

  face(o, u, v, lu, lv, s, seg = Infinity) {
    const nx = u[1] * v[2] - u[2] * v[1]
    const ny = u[2] * v[0] - u[0] * v[2]
    const nz = u[0] * v[1] - u[1] * v[0]
    const cu = Math.max(1, Math.ceil(lu / seg - 0.01))
    const cv = Math.max(1, Math.ceil(lv / seg - 0.01))
    const u0 = o[0] * u[0] + o[1] * u[1] + o[2] * u[2]
    const v0 = o[0] * v[0] + o[1] * v[1] + o[2] * v[2]
    const base = this.count
    for (let j = 0; j <= cv; j++) {
      for (let i = 0; i <= cu; i++) {
        const a = (lu * i) / cu
        const b = (lv * j) / cv
        this.vert(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b, nx, ny, nz, (u0 + a) / s.k, (v0 + b) / s.k, s)
      }
    }
    for (let j = 0; j < cv; j++) {
      for (let i = 0; i < cu; i++) {
        const a = base + j * (cu + 1) + i
        const d = a + cu + 1
        this.idx.push(a, a + 1, d + 1, a, d + 1, d)
      }
    }
  }

  box(x0, y0, z0, x1, y1, z1, s, seg, bottom = y0 > 0.01) {
    const b = [x0, y0, z0, x1, y1, z1]
    FACES.forEach((f, i) => {
      if (i === DOWN && !bottom) return
      const [lu, lv] = f.s(b)
      this.face(f.o(b), f.u, f.v, lu, lv, s, seg)
    })
  }

  // centred box, handy for models
  cube(x, y, z, w, h, d, s) {
    this.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, s, Infinity, true)
  }

  // upright cylinder or cone from y0 to y1
  cyl(x, y0, z, r0, y1, s, { r1 = r0, sides = 10, caps = true, rows = 1 } = {}) {
    const base = this.count
    const slope = (r0 - r1) / (y1 - y0)
    const inv = 1 / Math.hypot(1, slope)
    const around = Math.max(1, Math.round((Math.PI * 2 * Math.max(r0, r1)) / s.k))
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      const r = r0 + (r1 - r0) * t
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2
        const c = Math.cos(a)
        const n = Math.sin(a)
        const y = y0 + (y1 - y0) * t
        this.vert(x + c * r, y, z + n * r, c * inv, slope * inv, n * inv, (-i / sides) * around, y / s.k, s)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < sides; i++) {
        const a = base + j * (sides + 1) + i
        const d = a + sides + 1
        this.idx.push(a, d + 1, a + 1, a, d, d + 1)
      }
    }
    if (!caps) return
    for (const [y, r, up] of [[y1, r1, 1], [y0, r0, -1]]) {
      if (r < 0.01 || (up < 0 && y0 <= 0.01)) continue
      const c = this.count
      this.vert(x, y, z, 0, up, 0, x / s.k, z / s.k, s)
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2
        const px = x + Math.cos(a) * r
        const pz = z + Math.sin(a) * r
        this.vert(px, y, pz, 0, up, 0, px / s.k, pz / s.k, s)
      }
      for (let i = 1; i <= sides; i++) up > 0 ? this.idx.push(c, c + i + 1, c + i) : this.idx.push(c, c + i, c + i + 1)
    }
  }

  // runs fn, then rotates (z, x, y order) and moves everything it emitted
  at(x, y, z, { rx = 0, ry = 0, rz = 0, s = 1 }, fn) {
    const from = this.count
    fn(this)
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)]
    const turn = (list, i, k, ox, oy, oz) => {
      const a = list[i] * k
      const b = list[i + 1] * k
      const c = list[i + 2] * k
      const x1 = a * cz - b * sz
      const y1 = a * sz + b * cz
      const y2 = y1 * cx - c * sx
      const z2 = y1 * sx + c * cx
      list[i] = x1 * cy + z2 * sy + ox
      list[i + 1] = y2 + oy
      list[i + 2] = -x1 * sy + z2 * cy + oz
    }
    for (let i = from; i < this.count; i++) {
      turn(this.pos, i * 3, s, x, y, z)
      turn(this.nor, i * 3, 1, 0, 0, 0)
    }
  }

  pack(light) {
    const n = this.count
    const nor = new Int8Array(n * 4)
    const col = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(this.nor[i * 3 + k] * 127)
      for (let k = 0; k < 4; k++) col[i * 4 + k] = Math.round(Math.min(1, Math.max(0, this.col[i * 4 + k])) * 255)
    }
    return {
      pos: new Float32Array(this.pos),
      uv: new Float32Array(this.uv),
      nor,
      col,
      mat: new Uint8Array(this.mat),
      light,
      idx: n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
    }
  }
}
