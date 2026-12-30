import * as THREE from 'three'
import { InstancePool } from '../procedural/InstancePool.js'
import { robotModels } from '../procedural/models.js'
import { CHUNK_M } from './grid.js'

const CYCLE = 6
const BURST = 1.7
const ARM = 4
const light = new THREE.Vector3()

export class Hazards {
  constructor(g) {
    this.g = g
    this.list = []
    this.arms = new InstancePool(g.scene, robotModels.arm(g.quality.simple), g.world.propMaterial, 48)
  }

  sync(cx, cz) {
    this.list = []
    for (let j = cz - 1; j <= cz + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        for (const h of this.g.world.layout(i, j)?.hazards ?? []) {
          const x = h.x + i * CHUNK_M
          const z = h.z + j * CHUNK_M
          this.list.push({ ...h, x, z, light: this.g.world.lightAt(x, 2, z, light).clone(), on: false, emit: 0 })
        }
      }
    }
  }

  update(dt, time) {
    const { player, fx, audio } = this.g
    const p = player.body.position
    this.arms.begin()
    for (const h of this.list) {
      const dx = p.x - h.x
      const dz = p.z - h.z
      const dist = Math.hypot(dx, dz)
      if (h.t === 'arm') {
        const angle = h.phase + Math.sin(time * 0.55 + h.phase) * 1.9
        this.arms.add(h.x, 1.2, h.z, angle, h.light)
        if (dist < ARM + 1 && p.y < 2) {
          const along = dx * Math.sin(angle) + dz * Math.cos(angle)
          const across = Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle))
          if (along > 0.8 && along < ARM + 0.3 && across < 0.6 && !player.immune) {
            const side = Math.sign(dx * Math.cos(angle) - dz * Math.sin(angle)) || 1
            player.damage(22, 'lengan robot')
            player.immune = 1
            player.body.velocity.x += Math.cos(angle) * side * 7
            player.body.velocity.z -= Math.sin(angle) * side * 7
            audio.clang({ x: h.x, y: 1.5, z: h.z }, 0.4)
          }
        }
        continue
      }
      const phase = (time + h.phase) % CYCLE
      const on = phase < BURST
      if (dist < 40) {
        if (on && !h.on) audio.steam(h)
        if (on) {
          h.emit += dt * 26
          while (h.emit > 1) {
            h.emit--
            fx.steam(h.x + (Math.random() - 0.5) * 0.6, 0.2, h.z + (Math.random() - 0.5) * 0.6)
          }
        } else if (phase > CYCLE - 0.9 && Math.random() < dt * 12) fx.steam(h.x, 0.1, h.z, 0.35)
      }
      if (on && dist < 1.25 && p.y < 3.5) player.damage(17 * dt, 'uap panas', true)
      h.on = on
    }
    this.arms.end()
  }
}
