const SKIN = 1e-5

const overlaps = (p, r, h, b) => p.x + r > b.x0 && p.x - r < b.x1 && p.z + r > b.z0 && p.z - r < b.z1 && p.y + h > b.y0 && p.y < b.y1

const probe = { x: 0, y: 0, z: 0 }

// body: { position, velocity, radius, height, grounded }, boxes: [{ x0, y0, z0, x1, y1, z1 }]
export function moveBody(body, dt, boxes, stepHeight = 0) {
  const { position: p, velocity: v, radius: r, height: h } = body
  const wasGrounded = body.grounded
  body.grounded = false

  for (const [axis, lo, hi] of [['x', 'x0', 'x1'], ['z', 'z0', 'z1']]) {
    const step = v[axis] * dt
    if (step === 0) continue
    p[axis] += step
    for (const b of boxes) {
      if (!overlaps(p, r, h, b)) continue
      const rise = b.y1 - p.y
      if (wasGrounded && rise <= stepHeight) {
        probe.x = p.x
        probe.y = b.y1 + SKIN
        probe.z = p.z
        if (!boxes.some((o) => overlaps(probe, r, h, o))) {
          p.y = probe.y
          continue
        }
      }
      p[axis] = step > 0 ? b[lo] - r - SKIN : b[hi] + r + SKIN
      v[axis] = 0
    }
  }

  const step = v.y * dt
  if (step === 0) return
  p.y += step
  for (const b of boxes) {
    if (!overlaps(p, r, h, b)) continue
    if (step > 0) p.y = b.y0 - h - SKIN
    else {
      p.y = b.y1 + SKIN
      body.grounded = true
    }
    v.y = 0
  }
  if (p.y <= 0) {
    p.y = 0
    v.y = 0
    body.grounded = true
  }
}

export const bodyFits = (p, r, h, boxes) => !boxes.some((b) => overlaps(p, r, h, b))

export function rayBox(o, d, b) {
  let near = 0
  let far = Infinity
  for (const [a, lo, hi] of [['x', 'x0', 'x1'], ['y', 'y0', 'y1'], ['z', 'z0', 'z1']]) {
    if (Math.abs(d[a]) < 1e-8) {
      if (o[a] < b[lo] || o[a] > b[hi]) return -1
      continue
    }
    const inv = 1 / d[a]
    let t0 = (b[lo] - o[a]) * inv
    let t1 = (b[hi] - o[a]) * inv
    if (t0 > t1) [t0, t1] = [t1, t0]
    near = Math.max(near, t0)
    far = Math.min(far, t1)
    if (near > far) return -1
  }
  return near
}
