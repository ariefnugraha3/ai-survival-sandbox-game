export const TEX = {
  PANEL: 0, FLOOR: 1, CONCRETE: 2, RUST: 3, HAZARD: 4, PIPE: 5, TECH: 6,
  CONTAINER: 7, GRATE: 8, PLATE: 9, RUBBER: 10, SCREEN: 11,
  ASPHALT: 12, SIDEWALK: 13, ROOF: 14, DIRT: 15, PAINT: 16, WOOD: 17, SIGN: 18, BOARD: 19,
  TILES: 20, ZINC: 21, GRASS: 22, LEAF: 23, MARBLE: 24, BALLAST: 25, PAVING: 26, ROUTE: 27, NAME: 28,
  // from here on the tint only reaches coloured plaster and glass sits in the alpha channel
  PLASTER: 29, MURAL: 30, RUKO: 31, COLONIAL: 32, OFFICE: 33, GRID: 34, HOUSE: 35, SHOP: 36,
}
export const TEX_COUNT = 37
export const FACADE = TEX.PLASTER
export const SIGNS = [2, 8]
export const BOARDS = [2, 4]
export const ROUTES = [2, 4]
export const NAMES = [2, 16]
// order of the official boards in the texture
export const NAME_LIST = ['POSKO MONAS', 'STASIUN GAMBIR', 'STASIUN PASAR SENEN', 'STASIUN TANAH ABANG', 'STASIUN PALMERAH', 'PASAR SENEN', 'PASAR TANAH ABANG', 'PASAR BARU', 'PASAR PALMERAH', 'PLAZA ATRIUM', 'PLAZA INDONESIA', 'ITC ROXY MAS', 'MAL MANGGA DUA', 'PLAZA SENAYAN', 'BIOSKOP METROPOLE', 'HOTEL INDONESIA', 'HOTEL MENTENG', 'HOTEL BONJOL', 'HOTEL SUDIRMAN', 'RUMAH SAKIT', 'KANTOR WALI KOTA', 'KANTOR KECAMATAN', 'KANTOR KELURAHAN', 'BALAI KOTA', 'MUSEUM NASIONAL', 'SARINAH', 'HALTE BUS KOTA', 'DIRGAHAYU RI KE-81', 'SELAMAT DATANG', 'GUDANG', 'GELORA BUNG KARNO', 'GEDUNG DPR/MPR']
export const LIGHT_RANGE = 4

// l layer, c tint, e emissive, g gloss, k metres per texture tile
// extra: m metal, kv vertical metres per tile, ou and ov texture offsets in metres
export const style = (l, c = [1, 1, 1], e = 0, g = 0.4, k = 3, extra = null) => ({ l, c, e, g, k, m: 0, kv: k, ou: 0, ov: 0, ...extra })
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
// shapes sorted by how thick they are, distant chunks stop drawing after one of these cuts
export const LODS = [0.4, 0.2, 0.1, 0.05, 0]
export const SIDE = { EAST: 0, WEST: 1, TOP: 2, SOUTH: 4, NORTH: 5 }

export class GeoBuilder {
  // simple: fewer sides on round things and no chamfers, 1 keeps large ones round
  constructor(simple = false) {
    this.simple = simple
    this.marks = []
    this.whole = false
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
    this.mat.push(s.l, Math.min(255, s.e * 16), s.g * 255, s.m * 255)
  }

  // everything indexed since the last mark is one shape
  mark(size) {
    if (!this.whole) this.marks.push(this.idx.length, size)
  }

  face(o, u, v, lu, lv, s, seg = Infinity) {
    const nx = u[1] * v[2] - u[2] * v[1]
    const ny = u[2] * v[0] - u[0] * v[2]
    const nz = u[0] * v[1] - u[1] * v[0]
    const cu = Math.max(1, Math.ceil(lu / seg - 0.01))
    const cv = Math.max(1, Math.ceil(lv / seg - 0.01))
    const u0 = o[0] * u[0] + o[1] * u[1] + o[2] * u[2] + s.ou
    const v0 = o[0] * v[0] + o[1] * v[1] + o[2] * v[2] + s.ov
    const base = this.count
    for (let j = 0; j <= cv; j++) {
      for (let i = 0; i <= cu; i++) {
        const a = (lu * i) / cu
        const b = (lv * j) / cv
        this.vert(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b, nx, ny, nz, (u0 + a) / s.k, (v0 + b) / s.kv, s)
      }
    }
    for (let j = 0; j < cv; j++) {
      for (let i = 0; i < cu; i++) {
        const a = base + j * (cu + 1) + i
        const d = a + cu + 1
        this.idx.push(a, a + 1, d + 1, a, d + 1, d)
      }
    }
    this.mark(Math.min(lu, lv))
  }

  box(x0, y0, z0, x1, y1, z1, s, seg, bottom = y0 > 0.01) {
    const b = [x0, y0, z0, x1, y1, z1]
    FACES.forEach((f, i) => {
      if (i === DOWN && !bottom) return
      const [lu, lv] = f.s(b)
      this.face(f.o(b), f.u, f.v, lu, lv, s, seg)
    })
  }

  // one side of a box, see SIDE
  side(i, x0, y0, z0, x1, y1, z1, s, seg) {
    const b = [x0, y0, z0, x1, y1, z1]
    const f = FACES[i]
    const [lu, lv] = f.s(b)
    this.face(f.o(b), f.u, f.v, lu, lv, s, seg)
  }

  // a picture stretched over one side, cell picks a tile of a cols x rows atlas
  picture(i, x0, y0, z0, x1, y1, z1, s, [cols, rows], cell) {
    const from = this.count
    this.side(i, x0, y0, z0, x1, y1, z1, s)
    const cx = cell % cols
    const cy = rows - 1 - (Math.floor(cell / cols) % rows)
    ;[[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([u, v], k) => {
      this.uv[(from + k) * 2] = (cx + 0.01 + u * 0.98) / cols
      this.uv[(from + k) * 2 + 1] = (cy + 0.02 + v * 0.96) / rows
    })
  }

  // flat polygon; without a normal the corners run counter-clockwise seen from outside
  poly(points, s, normal = null, us = null) {
    let n = [0, 0, 0]
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]
      n[0] += (p[1] - q[1]) * (p[2] + q[2])
      n[1] += (p[2] - q[2]) * (p[0] + q[0])
      n[2] += (p[0] - q[0]) * (p[1] + q[1])
    })
    const flip = normal && n[0] * normal[0] + n[1] * normal[1] + n[2] * normal[2] < 0
    const len = Math.hypot(...n) || 1
    n = normal ?? n.map((k) => k / len)
    const flat = Math.abs(n[1]) > 0.7
    const base = this.count
    points.forEach((p, i) => {
      const m = us ? us[i] : n
      const h = flat ? p[0] : Math.abs(n[0]) > Math.abs(n[2]) ? p[2] : p[0]
      this.vert(p[0], p[1], p[2], m[0], m[1], m[2], (h + s.ou) / s.k, ((flat ? p[2] : p[1]) + s.ov) / s.kv, s)
    })
    for (let i = 2; i < points.length; i++) flip ? this.idx.push(base, base + i, base + i - 1) : this.idx.push(base, base + i - 1, base + i)
    this.mark([0, 1, 2].map((c) => Math.max(...points.map((p) => p[c])) - Math.min(...points.map((p) => p[c]))).sort((a, b) => b - a)[1])
  }

  // tilted face whose first edge is the eave, so tiles and sheets run down the slope
  slope(points, s) {
    const [p, q] = points
    const r = points[points.length - 1]
    const unit = (v) => {
      const l = Math.hypot(...v) || 1
      return v.map((k) => k / l)
    }
    const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]
    const u = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]])
    const n = unit(cross(u, [r[0] - p[0], r[1] - p[1], r[2] - p[2]]))
    const v = cross(n, u)
    const base = this.count
    for (const o of points) {
      const d = [o[0] - p[0], o[1] - p[1], o[2] - p[2]]
      this.vert(o[0], o[1], o[2], n[0], n[1], n[2], (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / s.k, (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / s.kv, s)
    }
    for (let i = 2; i < points.length; i++) this.idx.push(base, base + i - 1, base + i)
    this.mark(1)
  }

  // thin sheet seen from both sides
  sheet(points, s) {
    this.poly(points, s)
    this.poly([...points].reverse(), s)
  }

  // lumpy ball for crowns, rough shifts its corners
  blob(x, y, z, r, h, s, rng, rough = 0.2, sides = 7, rows = 4) {
    const base = this.count
    const n = this.simple ? Math.max(5, sides - 2) : sides
    const m = this.simple ? Math.max(3, rows - 1) : rows
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * Math.PI
      const [ring, up] = [Math.sin(a), Math.cos(a)]
      const first = 1 + (rng.next() - 0.5) * rough * 2
      for (let i = 0; i <= n; i++) {
        const t = ((i + (j % 2) / 2) / n) * Math.PI * 2
        const k = i === n || i === 0 ? first : 1 + (rng.next() - 0.5) * rough * 2
        const [dx, dz] = [Math.cos(t) * ring, Math.sin(t) * ring]
        this.vert(x + dx * r * k, y + up * h * k, z + dz * r * k, dx, up * 0.8 + 0.2, dz, (i / n) * Math.max(1, Math.round((r * 5) / s.k)), ((j / m) * h * 2.4) / s.kv, s)
      }
    }
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) {
        const p = base + j * (n + 1) + i
        const q = p + n + 1
        if (j) this.idx.push(p, p + 1, q)
        if (j < m - 1) this.idx.push(p + 1, q + 1, q)
      }
    }
    this.mark(r)
  }

  // centred box with chamfered edges, the small bevels are what catches the light
  cube(x, y, z, w, h, d, s, r = Math.min(0.035, Math.min(w, h, d) * 0.22)) {
    const half = [w / 2, h / 2, d / 2]
    if (r < 0.0012 || this.simple) return this.box(x - half[0], y - half[1], z - half[2], x + half[0], y + half[1], z + half[2], s, Infinity, true)
    // corner of the face lying on one axis
    const P = (sign, axis) => [x, y, z].map((o, i) => o + sign[i] * (half[i] - (i === axis ? 0 : r)))
    const unit = (axis, e) => [0, 1, 2].map((i) => (i === axis ? e : 0))
    for (let axis = 0; axis < 3; axis++) {
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3]
      const sign = (e, f, g) => {
        const out = [0, 0, 0]
        out[axis] = e
        out[p] = f
        out[q] = g
        return out
      }
      for (const e of [1, -1]) {
        this.poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([f, g]) => P(sign(e, f, g), axis)), s, unit(axis, e))
        // chamfer towards the next axis
        for (const f of [1, -1]) {
          const n = unit(axis, e).map((v, i) => (v + unit(p, f)[i]) * Math.SQRT1_2)
          this.poly([P(sign(e, f, -1), axis), P(sign(e, f, 1), axis), P(sign(e, f, 1), p), P(sign(e, f, -1), p)], s, n)
        }
      }
    }
    for (const e of [1, -1]) for (const f of [1, -1]) for (const g of [1, -1]) this.poly([0, 1, 2].map((axis) => P([e, f, g], axis)), s, [e * 0.57735, f * 0.57735, g * 0.57735])
  }

  // upright cylinder or cone from y0 to y1
  cyl(x, y0, z, r0, y1, s, { r1 = r0, sides: round = 10, caps = true, rows = 1 } = {}) {
    const sides = this.simple && (this.simple !== 1 || Math.max(r0, r1) < 0.6) ? Math.max(3, Math.round(round * 0.65)) : round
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
        this.vert(x + c * r, y, z + n * r, c * inv, slope * inv, n * inv, (-i / sides) * around, (y + s.ov) / s.kv, s)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < sides; i++) {
        const a = base + j * (sides + 1) + i
        const d = a + sides + 1
        this.idx.push(a, d + 1, a + 1, a, d, d + 1)
      }
    }
    const wide = Math.max(r0, r1) * 2
    if (!caps) return this.mark(Math.min(wide, y1 - y0))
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
    this.mark(wide)
  }

  // straight round bar between two points
  rod(a, b, r, s, sides = 5) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const len = Math.hypot(...d)
    const flat = Math.hypot(d[0], d[2])
    this.at(a[0], a[1], a[2], { rx: Math.atan2(flat, d[1]), ry: Math.atan2(d[0], d[2]) }, () => this.cyl(0, 0, 0, r, len, s, { sides, caps: false }))
  }

  // skin over cross sections, styleOf(section, strip) picks the material and may return null to skip
  loft(sections, styleOf, sharp = 0.72) {
    this.whole = true
    const quads = []
    for (let i = 0; i + 1 < sections.length; i++) {
      for (let k = 0; k + 1 < sections[i].length; k++) {
        const s = styleOf(i, k)
        const [a, b, c, d] = [sections[i][k], sections[i + 1][k], sections[i + 1][k + 1], sections[i][k + 1]]
        const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
        const f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]
        const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
        const len = Math.hypot(...n)
        if (len < 1e-7) continue
        quads.push({ s, p: [a, b, c, d], n: n.map((v) => v / len), w: len })
      }
    }
    const key = (p) => `${Math.round(p[0] * 500)},${Math.round(p[1] * 500)},${Math.round(p[2] * 500)}`
    const around = new Map()
    for (const q of quads) for (const p of q.p) around.has(key(p)) ? around.get(key(p)).push(q) : around.set(key(p), [q])
    for (const q of quads) {
      if (!q.s) continue
      const normals = q.p.map((p) => {
        const sum = [0, 0, 0]
        for (const o of around.get(key(p))) {
          if (o.n[0] * q.n[0] + o.n[1] * q.n[1] + o.n[2] * q.n[2] < sharp) continue
          for (let i = 0; i < 3; i++) sum[i] += o.n[i] * o.w
        }
        const len = Math.hypot(...sum) || 1
        return sum.map((v) => v / len)
      })
      this.poly(q.p, q.s, q.n, normals)
    }
    this.whole = false
    this.mark(1)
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

  // index with the big shapes first, cuts holds its length at every step of detail
  sorted() {
    const { idx, marks } = this
    const out = []
    const cuts = LODS.map((least, k) => {
      for (let i = 0, from = 0; i < marks.length; from = marks[i], i += 2) {
        if (marks[i + 1] < least || (k && marks[i + 1] >= LODS[k - 1])) continue
        for (let j = from; j < marks[i]; j++) out.push(idx[j])
      }
      return out.length
    })
    this.idx = out
    return cuts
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
