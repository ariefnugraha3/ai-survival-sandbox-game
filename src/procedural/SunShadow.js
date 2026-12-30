import * as THREE from 'three'
import { createCasterMaterial, shared } from './materials.js'

const REACH = 76
const SNAP = 6
// metres around the player in which moving things cast a shadow
const CLOSE = 36
const SLICES = 5
const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
const right = new THREE.Vector3()
const up = new THREE.Vector3()
const at = new THREE.Vector3()
const ball = new THREE.Sphere()
const m4 = new THREE.Matrix4()
const frustum = new THREE.Frustum()

const createMap = () => {
  const target = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
  const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedShortType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  target.depthTexture = depth
  return target
}

const createScene = () => {
  const scene = new THREE.Scene()
  scene.matrixWorldAutoUpdate = false
  return scene
}

const upload = (p) => {
  p.twin.count = p.pool.count
  if (!p.stale) return
  p.stale = false
  p.twin.instanceMatrix.clearUpdateRanges()
  p.twin.instanceMatrix.addUpdateRange(0, p.twin.count * 16)
  p.twin.instanceMatrix.needsUpdate = true
}

// looks along the sun at a point; whole texel steps keep the edges from crawling while walking
const aim = (camera, center, dir, back, texel) => {
  camera.position.copy(center).addScaledVector(dir, back)
  camera.lookAt(center)
  camera.updateMatrix()
  right.setFromMatrixColumn(camera.matrix, 0)
  up.setFromMatrixColumn(camera.matrix, 1)
  at.copy(camera.position)
  const [a, b] = [at.dot(right), at.dot(up)]
  camera.position.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b)
  camera.updateMatrixWorld()
}

// standing scenery has a large map that is redrawn over several frames into a spare one, and only when something changed.
// moving things have a small map of their own, so a walking robot does not cost the whole city
export class SunShadow {
  constructor(renderer, quality) {
    this.renderer = renderer
    this.still = createScene()
    this.moving = createScene()
    this.camera = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 1, 420)
    this.close = new THREE.OrthographicCamera(-CLOSE, CLOSE, CLOSE, -CLOSE, 1, 200)
    this.material = createCasterMaterial()
    this.instanced = createCasterMaterial()
    this.pools = []
    this.chunks = new Set()
    this.tick = 0
    this.dir = new THREE.Vector3()
    this.at = new THREE.Vector3(1e9, 0, 0)
    this.front = createMap()
    this.back = createMap()
    this.small = createMap()
    shared.uMoving.value = this.small.depthTexture
    this.tune(quality)
  }

  tune({ taps, shadow, shadowEvery }) {
    this.on = taps > 0
    this.every = this.on ? shadowEvery : 0
    shared.uTexel.value = (REACH * 2) / shadow
    shared.uMoves.value = 0
    // an empty shadow texture makes every draw that reads it fail, so it starts out fully lit
    for (const map of [this.front, this.back, this.small]) {
      const size = map === this.small ? (this.every ? shadow / 2 : 4) : this.on ? shadow : 4
      map.setSize(size, size)
      this.renderer.setRenderTarget(map)
      this.renderer.clear()
    }
    this.renderer.setRenderTarget(null)
    shared.uShadow.value = this.front.depthTexture
    this.job = null
    this.dirty = this.whole = true
    this.done = -99
  }

  // meshes share their geometry with the visible copy
  add(source) {
    const mesh = new THREE.Mesh(source.geometry, this.material)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(source.matrix)
    mesh.matrixWorld.copy(source.matrix)
    mesh.frustumCulled = false
    mesh.visible = false
    this.still.add(mesh)
    this.chunks.add(mesh)
    this.dirty = true
    return mesh
  }

  remove(mesh) {
    this.still.remove(mesh)
    this.chunks.delete(mesh)
    this.dirty = true
  }

  // the twin draws all instances, also those the camera does not see
  addPool(pool, moving = false) {
    const twin = new THREE.InstancedMesh(pool.mesh.geometry, this.instanced, 0)
    twin.instanceMatrix = new THREE.InstancedBufferAttribute(pool.matrices, 16).setUsage(THREE.DynamicDrawUsage)
    twin.frustumCulled = false
    twin.matrixAutoUpdate = false
    twin.visible = false
    ;(moving ? this.moving : this.still).add(twin)
    this.pools.push({ pool, twin, moving })
  }

  update(eye, sunDir, strength) {
    if (strength < 0.01 || !this.on) return
    this.tick++
    for (const p of this.pools) {
      if (!p.pool.changed) continue
      p.pool.changed = false
      p.stale = true
      if (!p.moving) this.dirty = true
    }
    if (!this.job && this.tick - this.done > 3) {
      const moved = Math.max(Math.abs(eye.x - this.at.x), Math.abs(eye.z - this.at.z))
      if (moved > SNAP * 3) this.whole = true
      if (moved > SNAP) this.at.set(eye.x, 0, eye.z)
      if (this.dirty || moved > SNAP || this.dir.distanceToSquared(sunDir) > 1e-7) this.begin(sunDir)
    }
    if (this.job) this.advance()
    if (this.every && this.tick % this.every === 0) this.follow(eye, sunDir)
  }

  begin(sunDir) {
    const { camera } = this
    this.dirty = false
    this.dir.copy(sunDir)
    aim(camera, this.at, sunDir, 210, shared.uTexel.value)
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(m4)
    const casters = []
    let sum = 0
    const cast = (mesh, size) => {
      casters.push([mesh, size])
      sum += size
    }
    for (const mesh of this.chunks) if (frustum.intersectsSphere(ball.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld))) cast(mesh, mesh.geometry.index.count)
    for (const p of this.pools) {
      if (p.moving) continue
      upload(p)
      if (p.twin.count) cast(p.twin, p.twin.count * p.twin.geometry.index.count)
    }
    const slices = [[]]
    const share = this.whole ? Infinity : sum / SLICES
    let left = share
    for (const [mesh, size] of casters) {
      if (left < size / 2) {
        slices.push([])
        left += share
      }
      slices[slices.length - 1].push(mesh)
      left -= size
    }
    this.whole = false
    this.job = { slices, first: true, matrix: m4.premultiply(bias).clone() }
  }

  advance() {
    const { job, renderer } = this
    const slice = job.slices.shift()
    for (const mesh of slice) mesh.visible = true
    renderer.autoClear = job.first
    job.first = false
    renderer.setRenderTarget(this.back)
    renderer.render(this.still, this.camera)
    renderer.setRenderTarget(null)
    renderer.autoClear = true
    for (const mesh of slice) mesh.visible = false
    if (job.slices.length) return
    ;[this.front, this.back] = [this.back, this.front]
    shared.uShadow.value = this.front.depthTexture
    shared.uSunMat.value.copy(job.matrix)
    this.job = null
    this.done = this.tick
  }

  follow(eye, sunDir) {
    let any = false
    for (const p of this.pools) {
      if (!p.moving) continue
      const { count, balls } = p.pool
      let near = false
      for (let i = 0; i < count && !near; i++) near = Math.hypot(balls[i * 4] - eye.x, balls[i * 4 + 2] - eye.z) < CLOSE + 6
      p.twin.visible = near
      if (near) upload(p)
      any ||= near
    }
    shared.uMoves.value = any ? 1 : 0
    if (!any) return
    const { close, renderer } = this
    aim(close, at.set(eye.x, 0, eye.z), sunDir, 100, (CLOSE * 2) / this.small.width)
    shared.uMoveMat.value.multiplyMatrices(close.projectionMatrix, close.matrixWorldInverse).premultiply(bias)
    renderer.setRenderTarget(this.small)
    renderer.render(this.moving, close)
    renderer.setRenderTarget(null)
  }
}
