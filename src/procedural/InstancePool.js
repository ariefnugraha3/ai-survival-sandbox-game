import * as THREE from 'three'

const m4 = new THREE.Matrix4()
const e = new THREE.Euler(0, 0, 0, 'YXZ')
const q = new THREE.Quaternion()
const p = new THREE.Vector3()
const s = new THREE.Vector3()
const c = new THREE.Color()

// fills an InstancedMesh from scratch: begin, add..., end
export class InstancePool {
  constructor(scene, geometry, material, capacity, tinted = true) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity)
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    if (tinted) this.mesh.setColorAt(0, c)
    this.capacity = capacity
    this.count = 0
    this.mesh.count = 0
    this.mesh.visible = false
    scene.add(this.mesh)
  }

  begin() {
    this.count = 0
  }

  add(x, y, z, yaw = 0, tint = null, pitch = 0, roll = 0, scale = 1, scaleY = scale, scaleZ = scale) {
    if (this.count >= this.capacity) return
    m4.compose(p.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, roll)), s.set(scale, scaleY, scaleZ))
    this.mesh.setMatrixAt(this.count, m4)
    if (tint && this.mesh.instanceColor) this.mesh.setColorAt(this.count, c.setRGB(tint.x, tint.y, tint.z))
    this.count++
  }

  end() {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.changed = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
