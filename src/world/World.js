import * as THREE from 'three'
import { LODS } from '../procedural/GeoBuilder.js'
import { MAX_LAMPS, createFarMaterial, createGlowMaterial, createSolidMaterial, shared, toGeometry, toGlowGeometry } from '../procedural/materials.js'
import { chunkKind, curbAt, medianAt, onPath, parkAt, railIndex, roadIndex, waterAt, zoneAt } from './city.js'
import { away, rayBox } from './collision.js'
import { CELL, CHUNK, CHUNK_M, CURB, LEVEL_H, SIZE, WORLD, cellMid, toCell, toChunk } from './grid.js'
import { generateLayout } from './layout.js'
import { paintGround } from './map.js'
import { createRegion } from './region.js'

export const FLY_HEIGHT = 4
const BLOCK_FLY = 2.6
// the far city comes in tiles of this many chunks
const TILE = 3
const TILES = WORLD / TILE
// how close the railing lets anyone come to the water
const BANK = 0.42
// chunks around the player whose layout is worked out in advance
const AHEAD = 4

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
    this.busy = new Uint8Array(TILES * TILES)
    this.stripes = []
    this.shine = []
    this.shadow = null
    this.chunks = new Map()
    this.layouts = new Array(WORLD * WORLD)
    this.heights = new Float32Array(SIZE * SIZE)
    this.roofs = new Uint8Array(SIZE * SIZE)
    this.navs = new Uint8Array(SIZE * SIZE)
    this.links = new Uint8Array(SIZE * SIZE)
    this.dynamic = new Map()
    this.edges = new Map()
    this.blocked = new Map()
    this.ready = []
    this.pending = new Map()
    this.onLayout = null
    this.found = []
    this.round = 0
    this.wantFar = true
    shared.uCity.value = new THREE.CanvasTexture(paintGround(quality.texture > 256 ? 2048 : 1024))
    shared.uCity.value.colorSpace = THREE.SRGBColorSpace
    shared.uCity.value.flipY = false
    shared.uCity.value.anisotropy = quality.anisotropy
    this.worker = new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }) => {
      if (data.far) this.installFar(data)
      else if (!data.scout) this.ready.push(data)
      else if (data.seed === this.region.seed && data.epoch === this.region.epoch) for (const L of data.found) if (!this.layouts[L.cz * WORLD + L.cx]) this.adopt(L)
    }
  }

  // the worker lays out the neighbourhood before a robot or the player gets there
  scout(cx, cz) {
    const list = []
    for (let j = -AHEAD; j <= AHEAD; j++) {
      for (let i = -AHEAD; i <= AHEAD; i++) {
        const [x, z] = [cx + i, cz + j]
        if (chunkKind(x, z) && !this.layouts[z * WORLD + x]) list.push([Math.max(Math.abs(i), Math.abs(j)), z * WORLD + x])
      }
    }
    list.sort((a, b) => a[0] - b[0])
    const { seed, epoch } = this.region
    for (let k = 0; k < list.length; k += 3) this.worker.postMessage({ seed, epoch, scout: list.slice(k, k + 3).map((l) => l[1]) })
  }

  // buildings survive a shift, everything generated does not
  setRegion(seed, epoch) {
    this.region = createRegion(seed, epoch)
    this.layouts.fill(undefined)
    this.pending.clear()
    this.ready.length = 0
    this.center = null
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
    return this.adopt(generateLayout(this.region, cx, cz))
  }

  adopt(L) {
    this.layouts[L.cz * WORLD + L.cx] = L
    const [ox, oz] = [L.cx * CHUNK, L.cz * CHUNK]
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const i = (oz + z) * SIZE + ox + x
        this.heights[i] = L.h[z * CHUNK + x]
        this.roofs[i] = L.roof[z * CHUNK + x]
        this.navs[i] = L.nav[z * CHUNK + x]
        this.links[i] = L.links[z * CHUNK + x]
      }
    }
    L.cells = new Array(CHUNK * CHUNK)
    for (const b of L.boxes) {
      const [x0, z0] = [Math.max(0, toCell(b.x0) - ox), Math.max(0, toCell(b.z0) - oz)]
      const [x1, z1] = [Math.min(CHUNK - 1, toCell(b.x1) - ox), Math.min(CHUNK - 1, toCell(b.z1) - oz)]
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) (L.cells[z * CHUNK + x] ??= []).push(b)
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

  // the exact rooms, the grid only knows them roughly
  inside(x, z) {
    return !!this.layout(toChunk(x), toChunk(z))?.rooms.some((r) => away(r, x, z) === 0)
  }

  // the drawn ground: carriageways lie a curb lower, physics stays flat
  groundAt(x, z) {
    if (curbAt(x, z) >= 0) return 0
    roadIndex.dist(x, z)
    const { hit, s, off } = roadIndex
    return hit && Math.abs(off) < hit.median && medianAt(hit, s) ? 0 : -CURB
  }

  // what the radar draws
  surface(x, z) {
    if (waterAt(x, z) < 0) return 'water'
    if (this.groundAt(x, z) < 0) return 'road'
    if (railIndex.dist(x, z) < 0) return 'rail'
    return onPath(x, z) < 0 ? 'path' : parkAt(x, z) ? 'park' : 'yard'
  }

  // nobody climbs the railing of a river
  keepDry(p) {
    const d = waterAt(p.x, p.z)
    if (d >= BANK) return
    const e = 0.2
    const [gx, gz] = [waterAt(p.x + e, p.z) - waterAt(p.x - e, p.z), waterAt(p.x, p.z + e) - waterAt(p.x, p.z - e)]
    const len = Math.hypot(gx, gz)
    if (len < 1e-4) return
    p.x += (gx / len) * (BANK - d)
    p.z += (gz / len) * (BANK - d)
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
    if (y < 4 && this.inside(x, z)) out.x += 16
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
            if (l.kind !== 'pole' && l.kind !== 'twin') continue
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
    return h < 99 && !this.navs[gz * SIZE + gx] && !this.blocked.has(gz * SIZE + gx)
  }

  // cost of a straight step to a neighbour cell, 0 when impossible
  stepCost(ax, az, bx, bz, fly) {
    // nobody plans a way through streets that are still unknown
    if (!this.layouts[((bz / CHUNK) | 0) * WORLD + ((bx / CHUNK) | 0)]) return 0
    if (!this.open(bx, bz, fly)) return 0
    // walls thinner than a cell belong to the cell east or south of them
    if (!fly && this.links[Math.max(az, bz) * SIZE + Math.max(ax, bx)] & (ax !== bx ? 1 : 2)) return 0
    const e = this.edges.size ? this.edgeBetween(ax, az, bx, bz) : null
    if (!e) return 1
    return fly ? (e.fly ? 0 : 1) : e.ground ? 0 : e.cost ?? 1
  }

  // each box once per round, no matter how many cells it covers
  boxesIn(gx, gz, out) {
    if (gx < 0 || gz < 0 || gx >= SIZE || gz >= SIZE) return
    this.height(gx, gz)
    const { round } = this
    const fixed = this.layouts[((gz / CHUNK) | 0) * WORLD + ((gx / CHUNK) | 0)].cells?.[(gz % CHUNK) * CHUNK + (gx % CHUNK)]
    if (fixed) {
      for (const b of fixed) {
        if (b.seen === round) continue
        b.seen = round
        out.push(b)
      }
    }
    const moving = this.dynamic.size && this.dynamic.get(gz * SIZE + gx)
    if (!moving) return
    for (const b of moving) {
      if (b.seen === round) continue
      b.seen = round
      out.push(b)
    }
  }

  query(x, z, r) {
    this.found.length = 0
    this.round++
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
    this.round++
    while (t <= best) {
      list.length = 0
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
      for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) if (chunkKind(cx + i, cz + j)) want.push([i * i + j * j, cx + i, cz + j])
      want.sort((a, b) => a[0] - b[0])
      this.scout(cx, cz)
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
    // houses reach over the border of their chunk
    const [x0, y0, z0, x1, y1, z1] = data.box
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 2)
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
    // neighbouring tiles lie next to each other in the index and are drawn in one go
    const { stripes, boxes, tileBoxes, busy } = this
    const { reach } = this.quality
    stripes.length = 0
    busy.fill(0)
    for (const c of this.chunks.values()) busy[((c.cz / TILE) | 0) * TILES + ((c.cx / TILE) | 0)] = 1
    const size = TILE * CHUNK_M
    const [tx0, tx1] = [Math.max(0, Math.floor((eye.x - reach) / size)), Math.min(TILES - 1, Math.floor((eye.x + reach) / size))]
    const [tz0, tz1] = [Math.max(0, Math.floor((eye.z - reach) / size)), Math.min(TILES - 1, Math.floor((eye.z + reach) / size))]
    const sees = (list, i) => view.seesBox(list[i * 5], -1, list[i * 5 + 1], list[i * 5 + 2], list[i * 5 + 4], list[i * 5 + 3])
    let open = null
    const take = (from, to, d) => {
      if (open?.to === from) {
        open.to = to
        open.d = Math.min(open.d, d)
      } else stripes.push((open = { from, to, d }))
    }
    for (let tz = tz0; tz <= tz1; tz++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = tz * TILES + tx
        const d = Math.hypot((tx + 0.5) * size - eye.x, (tz + 0.5) * size - eye.z)
        if (d > reach || !sees(tileBoxes, t)) continue
        const first = t * TILE * TILE
        if (!busy[t]) {
          take(first, first + TILE * TILE, d)
          continue
        }
        for (let k = 0; k < TILE * TILE; k++) {
          const id = (tz * TILE + ((k / TILE) | 0)) * WORLD + tx * TILE + (k % TILE)
          if (!this.chunks.has(id) && sees(boxes, first + k)) take(first + k, first + k + 1, d)
        }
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

  // the streets never change, so this happens once
  installFar(data) {
    this.farGroup = [toGeometry(data.solid), toGlowGeometry(data.glow), toGeometry(data.lines)].map((geometry, i) => {
      const m = new THREE.Mesh(geometry, this.farMaterials[i % 2])
      m.frustumCulled = false
      m.matrixAutoUpdate = false
      m.renderOrder = i === 1 ? 4 : 1
      this.scene.add(m)
      if (i === 2) return m
      m.visible = false
      m.starts = data.starts[i]
      m.runs = []
      drawRuns(m)
      return m
    })
    this.boxes = data.boxes
    this.tileBoxes = new Float32Array(TILES * TILES * 5)
    for (let t = 0; t < TILES * TILES; t++) {
      const out = [Infinity, Infinity, -Infinity, -Infinity, 0]
      for (let k = 0; k < TILE * TILE; k++) for (let c = 0; c < 5; c++) out[c] = Math[c < 2 ? 'min' : 'max'](out[c], data.boxes[(t * TILE * TILE + k) * 5 + c])
      this.tileBoxes.set(out, t * 5)
    }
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

  // the street underfoot and the part of town
  name(x, z) {
    const area = zoneAt(x, z).name
    const street = roadIndex.dist(x, z, true) < 0.5 ? roadIndex.hit.name : null
    return street && street !== area ? `${street}, ${area}` : area
  }
}

export { LEVEL_H }
