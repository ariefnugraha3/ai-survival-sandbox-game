import * as THREE from 'three'
import { DISTRICTS } from '../data/districts.js'
import { LODS } from '../procedural/GeoBuilder.js'
import { MAX_LAMPS, createFarMaterial, createGlowMaterial, createSolidMaterial, shared, toGeometry, toGlowGeometry } from '../procedural/materials.js'
import { rayBox } from './collision.js'
import { CELL, CHUNK, CHUNK_M, CURB, LEVEL_H, SIZE, WORLD, cellMid, onRoad, toCell, toChunk } from './grid.js'
import { generateLayout } from './layout.js'
import { createRegion } from './region.js'

export const FLY_HEIGHT = 4
const BLOCK_FLY = 3.4
// chunks around the player whose layout is worked out in advance
const AHEAD = 5

export const EDGE_WEST = 0
export const EDGE_NORTH = 1
const edgeKey = (gx, gz, side) => (gz * SIZE + gx) * 2 + side
// three.js draws the first visible stretch of the far city, the others follow with the same state
const drawRuns = (mesh) => {
  const { geometry, runs } = mesh
  mesh.onBeforeRender = () => geometry.setDrawRange(runs[0], runs[1])
  mesh.onAfterRender = (renderer) => {
    const gl = renderer.getContext()
    const { array } = geometry.index
    const type = array.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
    for (let i = 2; i < runs.length; i += 2) {
      gl.drawElements(gl.TRIANGLES, runs[i + 1], type, runs[i] * array.BYTES_PER_ELEMENT)
      renderer.info.update(runs[i + 1], gl.TRIANGLES, 1)
    }
  }
}

export class World {
  constructor(scene, quality) {
    this.scene = scene
    this.quality = quality
    this.material = createSolidMaterial()
    // instanced meshes get their own copy, sharing one makes three.js re-check the program on every draw
    this.propMaterial = createSolidMaterial()
    this.glow = createGlowMaterial()
    this.farMaterials = [createFarMaterial(), createGlowMaterial()]
    this.farGroup = []
    this.stripes = []
    this.shine = []
    this.shadow = null
    this.chunks = new Map()
    this.layouts = new Array(WORLD * WORLD)
    this.heights = new Float32Array(SIZE * SIZE)
    this.roofs = new Uint8Array(SIZE * SIZE)
    this.navs = new Uint8Array(SIZE * SIZE)
    this.dynamic = new Map()
    this.edges = new Map()
    this.blocked = new Map()
    this.ready = []
    this.pending = new Map()
    this.onLayout = null
    this.pool = Array.from({ length: 256 }, () => ({}))
    this.found = []
    this.worker = new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }) => (data.far ? this.installFar(data) : this.ready.push(data))
    this.rest()
  }

  // lays out the neighbourhood while the browser idles, before a robot or the player gets there
  rest() {
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(() => fn({ timeRemaining: () => 5 }), 200))
    idle((left) => {
      while (this.center !== null && left.timeRemaining() > 4 && this.explore());
      setTimeout(() => this.rest(), 60)
    })
  }

  explore() {
    const [cx, cz] = [this.center % WORLD, (this.center / WORLD) | 0]
    for (let r = 0; r <= AHEAD; r++) {
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r) {
          const [x, z] = [cx + i, cz + j]
          if (x < 0 || z < 0 || x >= WORLD || z >= WORLD || this.layouts[z * WORLD + x]) continue
          this.layout(x, z)
          return true
        }
      }
    }
    return false
  }

  // buildings survive a shift, everything generated does not
  setRegion(seed, epoch) {
    this.region = createRegion(seed, epoch)
    this.layouts.fill(undefined)
    this.pending.clear()
    this.ready.length = 0
    this.center = null
    this.wantFar = true
    this.shineAt = null
  }

  clearDynamic() {
    this.dynamic.clear()
    this.edges.clear()
    this.blocked.clear()
  }

  layout(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= WORLD || cz >= WORLD) return null
    const id = cz * WORLD + cx
    if (this.layouts[id]) return this.layouts[id]
    const L = generateLayout(this.region, cx, cz)
    this.layouts[id] = L
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const i = (cz * CHUNK + z) * SIZE + cx * CHUNK + x
        this.heights[i] = L.h[z * CHUNK + x]
        this.roofs[i] = L.roof[z * CHUNK + x]
        this.navs[i] = L.nav[z * CHUNK + x]
      }
    }
    L.cells = new Map()
    for (const b of L.boxes) {
      const w = { x0: b.x0 + cx * CHUNK_M, x1: b.x1 + cx * CHUNK_M, y0: b.y0, y1: b.y1, z0: b.z0 + cz * CHUNK_M, z1: b.z1 + cz * CHUNK_M }
      this.eachCell(w, (i) => (L.cells.has(i) ? L.cells.get(i).push(w) : L.cells.set(i, [w])))
    }
    return L
  }

  layoutAt(gx, gz) {
    return this.layout(Math.floor(gx / CHUNK), Math.floor(gz / CHUNK))
  }

  height(gx, gz) {
    if (gx < 0 || gz < 0 || gx >= SIZE || gz >= SIZE) return 99
    if (!this.layouts[((gz / CHUNK) | 0) * WORLD + ((gx / CHUNK) | 0)]) this.layoutAt(gx, gz)
    return this.heights[gz * SIZE + gx]
  }

  roofed(gx, gz) {
    return this.height(gx, gz) < 99 && this.roofs[gz * SIZE + gx] === 1
  }

  // the drawn ground: carriageways lie a curb lower, physics stays flat
  groundAt(x, z) {
    const [cx, cz] = [toChunk(x), toChunk(z)]
    const L = this.layout(cx, cz)
    return L && onRoad(L, x - cx * CHUNK_M, z - cz * CHUNK_M) ? -CURB : 0
  }

  district(x, z) {
    return this.region.district(toChunk(x), toChunk(z))
  }

  // 0 outside, 1 deep inside a gas chunk
  gasAt(x, z) {
    const cx = toChunk(x)
    const cz = toChunk(z)
    if (cx < 0 || cz < 0 || cx >= WORLD || cz >= WORLD || !this.region.gas(cx, cz)) return 0
    const lx = x - cx * CHUNK_M
    const lz = z - cz * CHUNK_M
    let edge = 99
    if (!this.region.gas(cx - 1, cz)) edge = Math.min(edge, lx)
    if (!this.region.gas(cx + 1, cz)) edge = Math.min(edge, CHUNK_M - lx)
    if (!this.region.gas(cx, cz - 1)) edge = Math.min(edge, lz)
    if (!this.region.gas(cx, cz + 1)) edge = Math.min(edge, CHUNK_M - lz)
    return Math.min(1, edge / 5)
  }

  lightAt(x, y, z, out) {
    out.set(0, 0, 0)
    const cx = toChunk(x)
    const cz = toChunk(z)
    for (let j = cz - 1; j <= cz + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        const L = this.layout(i, j)
        if (!L) continue
        for (const l of L.lamps) {
          const dx = l.x + i * CHUNK_M - x
          const dy = l.y - y
          const dz = l.z + j * CHUNK_M - z
          const d = (dx * dx + dy * dy + dz * dz) / (l.r * l.r)
          if (d >= 1) continue
          const k = (1 - d) * (1 - d) * 0.9
          out.x += l.c[0] * k
          out.y += l.c[1] * k
          out.z += l.c[2] * k
        }
      }
    }
    // see the instance colour in the solid shader
    if (y < 4 && this.roofed(toCell(x), toCell(z))) out.x += 16
    return out
  }

  // street lamps close enough to mirror in wet asphalt
  shineLamps(eye) {
    if (!this.quality.lamps) return
    if (!this.shineAt || Math.hypot(eye.x - this.shineAt.x, eye.z - this.shineAt.z) > 3) {
      this.shineAt = { x: eye.x, z: eye.z }
      const [cx, cz] = [toChunk(eye.x), toChunk(eye.z)]
      this.shine = []
      for (let j = cz - 1; j <= cz + 1; j++) {
        for (let i = cx - 1; i <= cx + 1; i++) {
          for (const l of this.layout(i, j)?.lamps ?? []) {
            if (l.kind !== 'pole' && l.kind !== 'wall') continue
            const [x, z] = [l.x + i * CHUNK_M, l.z + j * CHUNK_M]
            this.shine.push({ x, y: l.y, z, c: l.c, d: Math.hypot(x - eye.x, z - eye.z) })
          }
        }
      }
      this.shine.sort((a, b) => a.d - b.d)
    }
    for (let i = 0; i < MAX_LAMPS; i++) {
      const l = this.shine[i]
      if (!l) shared.uLampPos.value[i].set(0, -999, 0, 1)
      else {
        const k = 2.4 * shared.uBake.value * Math.max(0, 1 - l.d / 48)
        shared.uLampPos.value[i].set(l.x, l.y, l.z, 1 / 1100)
        shared.uLampColor.value[i].set(l.c[0] * k, l.c[1] * k, l.c[2] * k)
      }
    }
  }

  eachCell(b, fn) {
    const x1 = toCell(b.x1 - 1e-4)
    const z1 = toCell(b.z1 - 1e-4)
    for (let z = toCell(b.z0 + 1e-4); z <= z1; z++) for (let x = toCell(b.x0 + 1e-4); x <= x1; x++) fn(z * SIZE + x)
  }

  addBox(b) {
    this.eachCell(b, (i) => (this.dynamic.has(i) ? this.dynamic.get(i).push(b) : this.dynamic.set(i, [b])))
  }

  removeBox(b) {
    this.eachCell(b, (i) => {
      const list = this.dynamic.get(i)
      const at = list?.indexOf(b) ?? -1
      if (at >= 0) list.splice(at, 1)
    })
  }

  // edge rule: { ground, fly } booleans plus an optional walking cost
  setEdge(gx, gz, side, rule) {
    rule ? this.edges.set(edgeKey(gx, gz, side), rule) : this.edges.delete(edgeKey(gx, gz, side))
  }

  edgeBetween(ax, az, bx, bz) {
    if (ax !== bx) return this.edges.get(edgeKey(Math.max(ax, bx), az, EDGE_WEST))
    return this.edges.get(edgeKey(ax, Math.max(az, bz), EDGE_NORTH))
  }

  setBlocked(gx, gz, on) {
    on ? this.blocked.set(gz * SIZE + gx, true) : this.blocked.delete(gz * SIZE + gx)
  }

  open(gx, gz, fly) {
    const h = this.height(gx, gz)
    if (fly) return h < BLOCK_FLY && !this.roofs[gz * SIZE + gx]
    return h === 0 && !this.navs[gz * SIZE + gx] && !this.blocked.has(gz * SIZE + gx)
  }

  // cost of a straight step to a neighbour cell, 0 when impossible
  stepCost(ax, az, bx, bz, fly) {
    if (!this.open(bx, bz, fly)) return 0
    const e = this.edges.size ? this.edgeBetween(ax, az, bx, bz) : null
    if (!e) return 1
    return fly ? (e.fly ? 0 : 1) : e.ground ? 0 : e.cost ?? 1
  }

  boxesIn(gx, gz, out) {
    if (gx < 0 || gz < 0 || gx >= SIZE || gz >= SIZE) return
    const h = this.height(gx, gz)
    const i = gz * SIZE + gx
    if (h > 0) {
      const b = this.pool[this.used++ % 256]
      b.x0 = gx * CELL
      b.x1 = b.x0 + CELL
      b.z0 = gz * CELL
      b.z1 = b.z0 + CELL
      b.y0 = 0
      b.y1 = h
      b.owner = undefined
      out.push(b)
    }
    const fixed = this.layouts[((gz / CHUNK) | 0) * WORLD + ((gx / CHUNK) | 0)].cells.get(i)
    if (fixed) for (const b of fixed) out.push(b)
    const moving = this.dynamic.get(i)
    if (moving) for (const b of moving) out.push(b)
  }

  query(x, z, r) {
    this.found.length = 0
    this.used = 0
    for (let gz = toCell(z - r); gz <= toCell(z + r); gz++) for (let gx = toCell(x - r); gx <= toCell(x + r); gx++) this.boxesIn(gx, gz, this.found)
    return this.found
  }

  // walks the grid cell by cell, far cheaper than testing meshes
  raycast(o, d, max) {
    let best = max
    let box = null
    let ground = false
    if (d.y < 0 && -o.y / d.y < best) {
      best = -o.y / d.y
      ground = true
    }
    let gx = toCell(o.x)
    let gz = toCell(o.z)
    const sx = d.x > 0 ? 1 : -1
    const sz = d.z > 0 ? 1 : -1
    const dx = Math.abs(CELL / (d.x || 1e-9))
    const dz = Math.abs(CELL / (d.z || 1e-9))
    let tx = ((d.x > 0 ? (gx + 1) * CELL - o.x : o.x - gx * CELL) / CELL) * dx
    let tz = ((d.z > 0 ? (gz + 1) * CELL - o.z : o.z - gz * CELL) / CELL) * dz
    let t = 0
    const list = []
    while (t <= best) {
      list.length = 0
      this.used = 0
      this.boxesIn(gx, gz, list)
      for (const b of list) {
        const hit = rayBox(o, d, b)
        if (hit >= 0 && hit < best) {
          best = hit
          box = { ...b, ref: b }
          ground = false
        }
      }
      if (gx < 0 || gz < 0 || gx >= SIZE || gz >= SIZE) break
      if (tx < tz) {
        t = tx
        tx += dx
        gx += sx
      } else {
        t = tz
        tz += dz
        gz += sz
      }
    }
    return { t: best, hit: ground || !!box, ground, box, owner: box?.owner }
  }

  sees(a, b) {
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
    const len = Math.hypot(d.x, d.y, d.z)
    if (len < 0.01) return true
    d.x /= len
    d.y /= len
    d.z /= len
    return this.raycast(a, d, len - 0.05).t >= len - 0.06
  }

  // nearest walkable cell centre, spiralling outwards
  freeNear(x, z, max = 12) {
    const gx = toCell(x)
    const gz = toCell(z)
    for (let r = 0; r <= max; r++) {
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue
          const L = this.layoutAt(gx + i, gz + j)
          if (!L || !this.open(gx + i, gz + j, false)) continue
          if (L.reach[((gz + j) % CHUNK) * CHUNK + ((gx + i) % CHUNK)]) return { x: cellMid(gx + i), z: cellMid(gz + j) }
        }
      }
    }
    return { x, z }
  }

  update(x, z) {
    const cx = toChunk(x)
    const cz = toChunk(z)
    if (this.center !== cz * WORLD + cx) {
      this.center = cz * WORLD + cx
      const want = []
      const { radius, simple } = this.quality
      for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) if (this.layout(cx + i, cz + j)) want.push([i * i + j * j, cx + i, cz + j])
      want.sort((a, b) => a[0] - b[0])
      const { seed, epoch } = this.region
      for (const [, x1, z1] of want) {
        const id = z1 * WORLD + x1
        const old = this.chunks.get(id)
        const ring = Math.max(Math.abs(x1 - cx), Math.abs(z1 - cz))
        // 0 full detail, 1 for chunks a street away, 2 for weak machines
        const level = simple ? 2 : ring < 2 ? 0 : 1
        const has = this.pending.get(id) ?? (old?.epoch === epoch ? old.level : -1)
        if (has === level || (has === 0 && ring === 2 && !simple)) continue
        this.pending.set(id, level)
        this.worker.postMessage({ seed, epoch, cx: x1, cz: z1, simple: level })
      }
      for (const [id, chunk] of this.chunks) {
        if (Math.max(Math.abs(chunk.cx - cx), Math.abs(chunk.cz - cz)) > radius + 1) this.drop(id)
      }
      if (this.wantFar) {
        this.wantFar = false
        this.worker.postMessage({ seed, epoch, far: true })
      }
      this.onLayout?.(cx, cz)
    }
    // one upload per frame avoids hitches on weak gpus
    const data = this.ready.shift()
    if (data) this.install(data)
  }

  install(data) {
    if (data.seed !== this.region.seed || data.epoch !== this.region.epoch) return
    const id = data.cz * WORLD + data.cx
    // replaced by a later order while it was being built
    if (this.pending.get(id) !== data.simple && this.chunks.get(id)?.epoch === data.epoch) return
    if (this.pending.get(id) === data.simple) this.pending.delete(id)
    this.drop(id)
    const geometry = toGeometry(data.solid)
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(CHUNK_M / 2, data.top / 2, CHUNK_M / 2), Math.hypot(CHUNK_M * 0.72, data.top / 2))
    const mesh = new THREE.Mesh(geometry, this.material)
    const group = [mesh]
    if (data.glow.idx.length) {
      const glow = new THREE.Mesh(toGlowGeometry(data.glow), this.glow)
      glow.geometry.boundingSphere = geometry.boundingSphere
      glow.renderOrder = 4
      // indoor lamps burn all day, everything else waits for the evening
      glow.always = data.glow.col.some((v, i) => i % 4 === 3 && v >= 20)
      group.push(glow)
    }
    for (const m of group) {
      m.position.set(data.cx * CHUNK_M, 0, data.cz * CHUNK_M)
      m.updateMatrix()
      m.matrixAutoUpdate = false
      m.updateMatrixWorld()
      this.scene.add(m)
    }
    const chunk = { cx: data.cx, cz: data.cz, epoch: data.epoch, level: data.simple, group, cuts: data.cuts, length: data.cuts.at(-1), twin: this.shadow?.add(mesh) }
    // both copies share the geometry, each sets its own amount of detail
    mesh.onBeforeRender = () => geometry.setDrawRange(0, chunk.length)
    if (chunk.twin) chunk.twin.onBeforeRender = () => geometry.setDrawRange(0, data.cuts[1])
    this.chunks.set(id, chunk)
  }

  // picks the detail of every chunk and the visible part of the far city
  look(view) {
    const { eye, grain } = view
    for (const c of this.chunks.values()) {
      const dx = Math.max(c.cx * CHUNK_M - eye.x, eye.x - (c.cx + 1) * CHUNK_M, 0)
      const dz = Math.max(c.cz * CHUNK_M - eye.z, eye.z - (c.cz + 1) * CHUNK_M, 0)
      if (c.group[1]) c.group[1].visible = c.group[1].always || shared.uBake.value >= 0.01
      const least = Math.hypot(dx, dz) * grain
      c.length = c.cuts[Math.max(0, LODS.findIndex((size) => size <= least))]
    }
    const [solid, glow] = this.farGroup
    if (!solid) return
    // neighbouring chunks lie next to each other in the index and are drawn in one go
    const { stripes, tops } = this
    const { reach } = this.quality
    stripes.length = 0
    for (let cz = 0; cz < WORLD; cz++) {
      let open = null
      for (let cx = 0; cx < WORLD; cx++) {
        const id = cz * WORLD + cx
        const [x, z] = [cx * CHUNK_M, cz * CHUNK_M]
        const d = Math.hypot(x + CHUNK_M / 2 - eye.x, z + CHUNK_M / 2 - eye.z)
        if (d > reach || this.chunks.has(id) || !view.seesBox(x - 0.5, -1, z - 0.5, x + CHUNK_M + 0.5, tops[id], z + CHUNK_M + 0.5)) {
          open = null
          continue
        }
        if (open) open.to = id + 1
        else stripes.push((open = { from: id, to: id + 1, d }))
        open.d = Math.min(open.d, d)
      }
    }
    // near ones first, they hide what lies behind
    stripes.sort((a, b) => a.d - b.d)
    ;[solid, glow].forEach((m) => {
      m.runs.length = 0
      for (const { from, to } of stripes) if (m.starts[to] > m.starts[from]) m.runs.push(m.starts[from], m.starts[to] - m.starts[from])
      m.visible = m.runs.length > 0
    })
    if (shared.uBake.value < 0.01) glow.visible = false
  }

  installFar(data) {
    if (data.seed !== this.region.seed || data.epoch !== this.region.epoch) return
    for (const m of this.farGroup) {
      this.scene.remove(m)
      m.geometry.dispose()
    }
    this.farGroup = [toGeometry(data.solid), toGlowGeometry(data.glow)].map((geometry, i) => {
      const m = new THREE.Mesh(geometry, this.farMaterials[i])
      m.frustumCulled = false
      m.matrixAutoUpdate = false
      m.renderOrder = i ? 4 : 1
      m.visible = false
      m.starts = data.starts[i]
      m.runs = []
      drawRuns(m)
      this.scene.add(m)
      return m
    })
    this.tops = data.tops
  }

  drop(id) {
    const chunk = this.chunks.get(id)
    if (!chunk) return
    for (const m of chunk.group) {
      this.scene.remove(m)
      m.geometry.dispose()
    }
    if (chunk.twin) this.shadow.remove(chunk.twin)
    this.chunks.delete(id)
  }

  get loading() {
    return this.pending.size
  }

  name(x, z) {
    return DISTRICTS[this.district(x, z)].name
  }
}

export { LEVEL_H }
