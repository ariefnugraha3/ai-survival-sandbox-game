import * as THREE from 'three'
import { MAX_POINTS, createBeamMaterial, createDustMaterial, createParticleMaterial, shared } from './materials.js'

const m4 = new THREE.Matrix4()
const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()
const v3 = new THREE.Vector3()
const color = new THREE.Color()

class ParticlePool {
  constructor(scene, count, additive) {
    this.max = count
    this.list = []
    this.pos = new Float32Array(count * 3)
    this.col = new Float32Array(count * 4)
    this.size = new Float32Array(count)
    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    this.material = createParticleMaterial(additive)
    this.points = new THREE.Points(this.geometry, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = additive ? 6 : 5
    scene.add(this.points)
  }

  add(p) {
    if (this.list.length >= this.max) this.list.shift()
    p.age = 0
    this.list.push(p)
  }

  update(dt) {
    let n = 0
    for (const p of this.list) {
      p.age += dt
      if (p.age >= p.life) continue
      p.vy -= p.gravity * dt
      const drag = Math.exp(-p.drag * dt)
      p.vx *= drag
      p.vy *= drag
      p.vz *= drag
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.gravity > 0 && p.y < 0.03) {
        p.y = 0.03
        p.vy *= -0.35
      }
      this.list[n++] = p
    }
    this.list.length = n
    for (let i = 0; i < n; i++) {
      const p = this.list[i]
      const t = p.age / p.life
      this.pos[i * 3] = p.x
      this.pos[i * 3 + 1] = p.y
      this.pos[i * 3 + 2] = p.z
      this.col[i * 4] = p.r
      this.col[i * 4 + 1] = p.g
      this.col[i * 4 + 2] = p.b
      this.col[i * 4 + 3] = p.a * (1 - t) * Math.min(1, t * 8 + 0.2)
      this.size[i] = p.s0 + (p.s1 - p.s0) * t
    }
    this.geometry.setDrawRange(0, n)
    this.points.visible = n > 0
    if (n) for (const a of Object.values(this.geometry.attributes)) a.needsUpdate = true
  }
}

export class Effects {
  constructor(scene, quality) {
    this.hot = new ParticlePool(scene, quality.particles, true)
    this.smoke = new ParticlePool(scene, quality.particles >> 1, false)
    this.lights = []
    this.beams = []
    this.beamMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), createBeamMaterial(), 64)
    this.beamMesh.setColorAt(0, color)
    this.beamMesh.frustumCulled = false
    this.beamMesh.renderOrder = 6
    scene.add(this.beamMesh)

    const dust = new THREE.BufferGeometry()
    dust.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: quality.dust * 3 }, Math.random), 3))
    this.dust = new THREE.Points(dust, createDustMaterial())
    this.dust.frustumCulled = false
    scene.add(this.dust)
  }

  resize(height, fov) {
    const scale = height / (2 * Math.tan((fov * Math.PI) / 360))
    this.hot.material.uniforms.uScale.value = scale
    this.smoke.material.uniforms.uScale.value = scale
  }

  burst(pool, x, y, z, n, { speed = 3, up = 1, color: c = [1, 0.6, 0.2], alpha = 1, life = 0.5, size = 0.05, grow = 0, gravity = 9, drag = 0.6, dir = null, spread = 1 }) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      const u = Math.random() * 2 - 1
      const r = Math.sqrt(1 - u * u) * spread
      const k = speed * (0.35 + Math.random() * 0.65)
      pool.add({
        x, y, z,
        vx: (Math.cos(a) * r + (dir ? dir.x * 1.5 : 0)) * k,
        vy: (u * spread + (dir ? dir.y * 1.5 : 0)) * k + up,
        vz: (Math.sin(a) * r + (dir ? dir.z * 1.5 : 0)) * k,
        r: c[0], g: c[1], b: c[2], a: alpha,
        life: life * (0.6 + Math.random() * 0.6), s0: size, s1: size + grow, gravity, drag,
      })
    }
  }

  sparks(x, y, z, n = 10, c = [3, 1.7, 0.6]) {
    this.burst(this.hot, x, y, z, n, { color: c, speed: 4.5, life: 0.5, size: 0.05 })
  }

  steam(x, y, z, strength = 1) {
    this.burst(this.smoke, x, y, z, 1, { color: [0.42, 0.42, 0.44], alpha: 0.32 * strength, speed: 0.5, up: 5.5 * strength, life: 1.1, size: 0.5, grow: 1.9, gravity: -0.5, drag: 1.4 })
  }

  gas(x, y, z) {
    this.burst(this.smoke, x, y, z, 1, { color: [0.1, 0.17, 0.05], alpha: 0.16, speed: 0.3, up: 0.1, life: 4, size: 2, grow: 2.5, gravity: 0, drag: 0.2 })
  }

  explosion(x, y, z, scale = 1) {
    this.burst(this.hot, x, y, z, 26, { color: [4, 1.6, 0.4], speed: 7 * scale, life: 0.45, size: 0.9 * scale, grow: 1.4 * scale, gravity: 0, drag: 3 })
    this.burst(this.hot, x, y, z, 30, { color: [4, 2, 0.7], speed: 13 * scale, life: 0.9, size: 0.07, up: 3 })
    this.burst(this.smoke, x, y, z, 14, { color: [0.05, 0.045, 0.04], alpha: 0.6, speed: 3 * scale, life: 1.8, size: 1.2 * scale, grow: 2.4 * scale, gravity: -0.8, drag: 1.6 })
    this.flash(x, y, z, [9, 4.5, 1.4], 18 * scale, 0.4)
  }

  // short light that fades by itself
  flash(x, y, z, c, radius, life) {
    this.lights.push({ x, y, z, c, radius, life, age: 0 })
  }

  beam(from, to, c, width, life) {
    if (this.beams.length >= 64) this.beams.shift()
    this.beams.push({ from: from.clone(), to: to.clone(), c, width, life, age: 0 })
  }

  update(dt, eye, steady) {
    this.hot.update(dt)
    this.smoke.update(dt)

    this.beams = this.beams.filter((b) => (b.age += dt) < b.life)
    this.beams.forEach((b, i) => {
      v1.subVectors(b.to, b.from)
      const len = v1.length() || 0.01
      v2.addVectors(b.from, b.to).multiplyScalar(0.5)
      m4.lookAt(b.from, b.to, Math.abs(v1.y / len) > 0.98 ? v3.set(1, 0, 0) : v3.set(0, 1, 0))
      const w = b.width * (1 - b.age / b.life)
      m4.scale(v3.set(w, w, len)).setPosition(v2)
      this.beamMesh.setMatrixAt(i, m4)
      this.beamMesh.setColorAt(i, color.setRGB(...b.c))
    })
    this.beamMesh.count = this.beams.length
    this.beamMesh.visible = this.beams.length > 0
    if (this.beams.length) {
      this.beamMesh.instanceMatrix.needsUpdate = true
      this.beamMesh.instanceColor.needsUpdate = true
    }

    // the strongest nearby lights win the few shader slots
    this.lights = this.lights.filter((l) => (l.age += dt) < l.life)
    const all = [...this.lights.map((l) => ({ ...l, k: 1 - l.age / l.life })), ...steady.map((l) => ({ ...l, k: l.k ?? 1 }))]
    for (const l of all) l.rank = Math.hypot(l.x - eye.x, l.y - eye.y, l.z - eye.z) - l.radius - (l.age === undefined ? 0 : 8)
    all.sort((a, b) => a.rank - b.rank)
    for (let i = 0; i < MAX_POINTS; i++) {
      const l = all[i]
      if (l) {
        shared.uPointPos.value[i].set(l.x, l.y, l.z, l.radius)
        shared.uPointColor.value[i].set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k)
      } else shared.uPointPos.value[i].set(0, -999, 0, 0.001)
    }
  }

  clear() {
    this.hot.list.length = this.smoke.list.length = this.lights.length = this.beams.length = 0
  }
}
