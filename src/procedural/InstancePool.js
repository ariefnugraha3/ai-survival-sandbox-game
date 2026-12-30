import * as THREE from 'three'

const m4 = new THREE.Matrix4()
const e = new THREE.Euler(0, 0, 0, 'YXZ')
const q = new THREE.Quaternion()
const p = new THREE.Vector3()
const s = new THREE.Vector3()

export const pools = []

// filled from scratch with begin, add..., end; cull then hands only the visible ones to the gpu
export class InstancePool {
  // far: metres after which an instance is dropped, by default it follows from its size
  constructor(scene, geometry, material, capacity, tinted = true, far = 0) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    this.ball = geometry.boundingSphere
    this.far = far
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity)
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    if (tinted) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage)
      this.tints = new Float32Array(capacity * 3)
    }
    this.matrices = new Float32Array(capacity * 16)
    this.balls = new Float32Array(capacity * 4)
    this.shown = new Uint16Array(capacity)
    this.capacity = capacity
    this.count = 0
    this.mesh.count = 0
    this.mesh.visible = false
    scene.add(this.mesh)
    pools.push(this)
  }

  begin() {
    this.count = 0
  }

  add(x, y, z, yaw = 0, tint = null, pitch = 0, roll = 0, scale = 1, scaleY = scale, scaleZ = scale) {
    const n = this.count
    if (n >= this.capacity) return
    m4.compose(p.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, roll)), s.set(scale, scaleY, scaleZ))
    m4.toArray(this.matrices, n * 16)
    p.copy(this.ball.center).applyMatrix4(m4)
    this.balls[n * 4] = p.x
    this.balls[n * 4 + 1] = p.y
    this.balls[n * 4 + 2] = p.z
    this.balls[n * 4 + 3] = this.ball.radius * Math.max(scale, scaleY, scaleZ)
    if (this.tints) {
      this.tints[n * 3] = tint ? tint.x : 0
      this.tints[n * 3 + 1] = tint ? tint.y : 0
      this.tints[n * 3 + 2] = tint ? tint.z : 0
    }
    this.count++
  }

  end() {
    this.changed = this.fresh = true
  }

  // reach: metres of sight per metre of size
  cull(view, reach) {
    const { mesh, balls, shown } = this
    const { eye } = view
    let n = 0
    let same = !this.fresh
    for (let i = 0; i < this.count; i++) {
      const [x, y, z, r] = [balls[i * 4], balls[i * 4 + 1], balls[i * 4 + 2], balls[i * 4 + 3]]
      const far = (this.far || r * reach) + r
      if ((x - eye.x) ** 2 + (z - eye.z) ** 2 > far * far || !view.sees(x, y, z, r)) continue
      if (shown[n] !== i) {
        shown[n] = i
        same = false
      }
      n++
    }
    if (n === 0 || (same && n === mesh.count)) {
      mesh.count = n
      mesh.visible = n > 0
      return
    }
    mesh.count = n
    mesh.visible = true
    this.fresh = false
    this.fill(mesh.instanceMatrix, this.matrices, n)
    if (this.tints) this.fill(mesh.instanceColor, this.tints, n)
  }

  fill(attribute, from, n) {
    const { array, itemSize: k } = attribute
    for (let i = 0; i < n; i++) {
      const [a, b] = [i * k, this.shown[i] * k]
      for (let c = 0; c < k; c++) array[a + c] = from[b + c]
    }
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0, n * k)
    attribute.needsUpdate = true
  }
}
