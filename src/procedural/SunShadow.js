import * as THREE from 'three'
import { createCasterMaterial, shared } from './materials.js'

const REACH = 76
const SNAP = 6
const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
const right = new THREE.Vector3()
const up = new THREE.Vector3()
const at = new THREE.Vector3()

// one sun shadow map around the player. standing scenery is redrawn only when something changed,
// moving things every few frames, so weak machines pay for it once in a while
export class SunShadow {
  constructor(renderer, quality) {
    this.renderer = renderer
    this.size = quality.shadow
    this.every = quality.shadowEvery
    this.scene = new THREE.Scene()
    this.scene.matrixWorldAutoUpdate = false
    this.camera = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 1, 420)
    this.material = createCasterMaterial()
    this.instanced = createCasterMaterial()
    this.pools = []
    this.dirty = true
    this.tick = 0
    this.dir = new THREE.Vector3()
    this.at = new THREE.Vector3(1e9, 0, 0)
    this.target = new THREE.WebGLRenderTarget(this.size, this.size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
    const depth = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedIntType)
    depth.compareFunction = THREE.LessEqualCompare
    depth.minFilter = depth.magFilter = THREE.LinearFilter
    this.target.depthTexture = depth
    shared.uShadow.value = depth
    shared.uTexel.value = (REACH * 2) / this.size
  }

  // meshes share their geometry with the visible copy
  add(source) {
    const mesh = new THREE.Mesh(source.geometry, this.material)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(source.matrix)
    mesh.matrixWorld.copy(source.matrix)
    this.scene.add(mesh)
    this.dirty = true
    return mesh
  }

  remove(mesh) {
    this.scene.remove(mesh)
    this.dirty = true
  }

  addPool(pool, moving = false) {
    if (moving && !this.every) return
    const { mesh } = pool
    const twin = new THREE.InstancedMesh(mesh.geometry, this.instanced, 0)
    twin.instanceMatrix = mesh.instanceMatrix
    twin.frustumCulled = false
    twin.matrixAutoUpdate = false
    this.scene.add(twin)
    this.pools.push({ pool, twin, moving })
  }

  update(eye, sunDir, strength) {
    if (strength < 0.01) return
    this.tick++
    let moving = false
    for (const p of this.pools) {
      if (p.pool.changed) {
        p.pool.changed = false
        if (p.moving) moving ||= p.pool.count > 0 || p.twin.count > 0
        else this.dirty = true
      }
      p.twin.count = p.pool.count
      p.twin.visible = p.pool.count > 0
    }
    const turned = this.dir.distanceToSquared(sunDir) > 1e-7
    const moved = Math.max(Math.abs(eye.x - this.at.x), Math.abs(eye.z - this.at.z)) > SNAP
    if (!this.dirty && !turned && !moved && !(moving && this.tick % this.every === 0)) return
    // a burst of streaming chunks is drawn once, not once per chunk
    if (this.dirty && !turned && !moved && this.tick - (this.drawn ?? -99) < 6) return
    this.drawn = this.tick
    this.dirty = false
    if (moved) this.at.set(eye.x, 0, eye.z)
    this.dir.copy(sunDir)

    const { camera } = this
    camera.position.copy(this.at).addScaledVector(sunDir, 210)
    camera.lookAt(this.at)
    camera.updateMatrix()
    // whole texel steps keep the edges from crawling while walking
    right.setFromMatrixColumn(camera.matrix, 0)
    up.setFromMatrixColumn(camera.matrix, 1)
    const texel = shared.uTexel.value
    at.copy(camera.position)
    const [a, b] = [at.dot(right), at.dot(up)]
    camera.position.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b)
    camera.updateMatrixWorld()
    shared.uSunMat.value.copy(bias).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)

    const { renderer } = this
    renderer.setRenderTarget(this.target)
    renderer.render(this.scene, camera)
    renderer.setRenderTarget(null)
  }
}
