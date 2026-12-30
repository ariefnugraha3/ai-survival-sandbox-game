import * as THREE from 'three'

const m4 = new THREE.Matrix4()
const frustum = new THREE.Frustum()

// what the camera can see this frame, shared by everything that culls itself
export class View {
  constructor() {
    this.eye = new THREE.Vector3()
    this.planes = new Float32Array(16)
    this.grain = 0
  }

  // height in drawn pixels, pixels is the size below which a detail may be left out
  set(camera, height, pixels) {
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    this.grain = (2 * pixels) / (camera.projectionMatrix.elements[5] * height)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (let i = 0; i < 4; i++) {
      const { normal, constant } = frustum.planes[i]
      this.planes.set([normal.x, normal.y, normal.z, constant], i * 4)
    }
  }

  sees(x, y, z, r) {
    const p = this.planes
    for (let i = 0; i < 16; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false
    return true
  }

  seesBox(x0, y0, z0, x1, y1, z1) {
    const p = this.planes
    for (let i = 0; i < 16; i += 4) if (p[i] * (p[i] > 0 ? x1 : x0) + p[i + 1] * (p[i + 1] > 0 ? y1 : y0) + p[i + 2] * (p[i + 2] > 0 ? z1 : z0) + p[i + 3] < 0) return false
    return true
  }
}
