import { WORLD } from './grid.js'
import { generateLayout } from './layout.js'
import { buildChunk, buildFar } from './mesher.js'
import { createRegion } from './region.js'

let region = null
let cache = new Map()

const getLayout = (cx, cz) => {
  if (cx < 0 || cz < 0 || cx >= WORLD || cz >= WORLD) return null
  const key = cz * WORLD + cx
  if (!cache.has(key)) {
    if (cache.size > 400) cache.delete(cache.keys().next().value)
    cache.set(key, generateLayout(region, cx, cz))
  }
  return cache.get(key)
}

self.onmessage = ({ data }) => {
  if (region?.seed !== data.seed || region.epoch !== data.epoch) {
    region = createRegion(data.seed, data.epoch)
    cache = new Map()
  }
  if (data.scout) {
    const found = data.scout.map((id) => {
      const { cx, cz, kind, h, nav, roof, links, reach, lamps, loot, hazards, boxes, rooms } = getLayout(id % WORLD, Math.floor(id / WORLD))
      return { cx, cz, kind, h, nav, roof, links, reach, lamps, loot, hazards, boxes, rooms }
    })
    return self.postMessage({ ...data, found })
  }
  const mesh = data.far ? buildFar() : buildChunk(getLayout, region, data.cx, data.cz, data.simple)
  const buffers = [...Object.values(mesh.solid), ...Object.values(mesh.lines ?? {}), ...Object.values(mesh.glow)].filter(Boolean).map((a) => a.buffer)
  self.postMessage({ ...data, ...mesh }, buffers)
}
