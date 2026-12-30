import { WORLD } from './grid.js'
import { generateLayout } from './layout.js'
import { buildChunk, buildFar } from './mesher.js'
import { createRegion } from './region.js'

let region = null
let cache = new Map()

const getLayout = (cx, cz) => {
  if (cx < 0 || cz < 0 || cx >= WORLD || cz >= WORLD) return null
  const key = cz * WORLD + cx
  if (!cache.has(key)) cache.set(key, generateLayout(region, cx, cz))
  return cache.get(key)
}

self.onmessage = ({ data }) => {
  if (region?.seed !== data.seed || region.epoch !== data.epoch) {
    region = createRegion(data.seed, data.epoch)
    cache = new Map()
  }
  const mesh = data.far ? buildFar(getLayout) : buildChunk(getLayout, data.cx, data.cz, data.simple)
  const buffers = [...Object.values(mesh.solid), ...Object.values(mesh.glow)].filter(Boolean).map((a) => a.buffer)
  self.postMessage({ ...data, ...mesh }, buffers)
}
