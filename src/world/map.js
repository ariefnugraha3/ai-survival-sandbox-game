import { along, chunkKind, fillOf, lotsOf, medianAt, parks, paths, rails, rivers, roads, toll, wall, zoneOfChunk } from './city.js'
import { CHUNK_M, WORLD, WORLD_M, isHome } from './grid.js'

const YARD = { park: '#66713f', gov: '#6d7547', villa: '#6a7345', cbd: '#8b8982', house: '#776b58', kampung: '#75685a' }

const trail = (c, pts) => {
  c.beginPath()
  for (const [x, z] of pts) c.lineTo(x, z)
}

const stroke = (c) => (pts, width, color, cap = 'butt') => {
  trail(c, pts)
  c.lineCap = cap
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

// the ground of the whole city seen from above, one metre is one unit
export function paintGround(size) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d', { alpha: false })
  c.scale(size / WORLD_M, size / WORLD_M)
  c.lineJoin = 'round'
  for (let cz = 0; cz < WORLD; cz++) {
    for (let cx = 0; cx < WORLD; cx++) {
      c.fillStyle = isHome(cx, cz) ? YARD.park : (YARD[zoneOfChunk(cx, cz).mood] ?? '#807c74')
      c.fillRect(cx * CHUNK_M, cz * CHUNK_M, CHUNK_M + 1, CHUNK_M + 1)
    }
  }
  const line = stroke(c)
  for (const p of parks) {
    trail(c, p.pts)
    c.fillStyle = YARD.park
    c.fill()
  }
  for (const p of paths) line(p.pts, p.half * 2, '#938b83')
  for (const r of rivers) line(r.pts, r.half * 2, '#4b3d2a')
  for (const r of rails) if (!r.up) line(r.pts, 7.4, '#6b655e')
  const wide = [...roads].sort((a, b) => a.rank - b.rank)
  for (const r of wide) line(r.pts, r.outer * 2, '#98948b')
  for (const r of wide) line(r.pts, r.half * 2, r.rank > 1 ? '#585756' : '#86837c', 'round')
  const p = {}
  for (const r of wide) {
    if (r.rank < 2 || r.cls === 'ramp') continue
    c.fillStyle = r.median ? '#5f6b3c' : '#a9a7a0'
    for (let s = 3; s < r.total - 3; s += 6) {
      if (r.median && !medianAt(r, s)) continue
      along(r, s, p)
      c.save()
      c.transform(p.tx, p.tz, -p.tz, p.tx, p.x, p.z)
      r.median ? c.fillRect(-3, -r.median, 6.2, r.median * 2) : c.fillRect(-2, -0.3, 4, 0.6)
      c.restore()
    }
  }
  for (const r of rails) if (r.up) line(r.pts, 8.8, '#8a867e')
  line(toll.pts, toll.half * 2, '#605f5e')
  return canvas
}

// the plan the city was built from, in its own colours
export function paintPlan(size) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d', { alpha: false })
  c.scale(size / WORLD_M, size / WORLD_M)
  c.lineJoin = 'round'
  c.fillStyle = '#171c20'
  c.fillRect(0, 0, WORLD_M, WORLD_M)
  const line = stroke(c)
  trail(c, wall.pts)
  c.fillStyle = '#272e33'
  c.fill()
  for (const p of parks) {
    trail(c, p.pts)
    c.fillStyle = '#2f4630'
    c.fill()
  }
  c.fillStyle = '#3b444a'
  for (let i = 0; i < WORLD * WORLD; i++) {
    const [cx, cz] = [i % WORLD, (i / WORLD) | 0]
    if (!chunkKind(cx, cz)) continue
    for (const B of [...lotsOf(cx, cz), ...fillOf(cx, cz).houses]) {
      if (!B.w) continue
      c.save()
      c.translate(B.x, B.z)
      c.rotate(-B.yaw)
      c.fillRect(-B.w / 2, -B.d / 2, B.w, B.d)
      c.restore()
    }
  }
  for (const p of paths) line(p.pts, p.half * 2, '#55604f')
  for (const r of rivers) line(r.pts, Math.max(7, r.half * 2), '#2f6fb0')
  const look = { gang: [4.5, '#b8524a'], jalan: [8.5, '#a9b0b4'], ramp: [8.5, '#a9b0b4'], ring: [13, '#d9a92e'], raya: [22, '#d9a92e'] }
  for (const r of [...roads].sort((a, b) => a.rank - b.rank)) line(r.pts, ...look[r.cls], 'round')
  line(toll.pts, 14, '#8c7432')
  for (const r of rails) {
    line(r.pts, 9, '#0b0d0f')
    c.setLineDash([14, 14])
    line(r.pts, 5.5, '#eceae4')
    c.setLineDash([])
  }
  line(wall.pts, 8, '#f07a3a')
  return canvas
}
