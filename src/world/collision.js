const SKIN = 1e-5
const STRIDE = 0.18

// boxes are upright: { x0, y0, z0, x1, y1, z1 }, turned ones add { c, s, mx, mz, hx, hz }
export function turned(x, z, yaw, hx, hz, y0, y1, extra) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  const [ex, ez] = [Math.abs(c) * hx + Math.abs(s) * hz, Math.abs(s) * hx + Math.abs(c) * hz]
  return { x0: x - ex, y0, z0: z - ez, x1: x + ex, y1, z1: z + ez, c, s, mx: x, mz: z, hx, hz, ...extra }
}
// distance from a point to the footprint, 0 inside
export function away(b, x, z) {
  if (b.c === undefined) return Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1))
  const [dx, dz] = [x - b.mx, z - b.mz]
  return Math.hypot(Math.max(0, Math.abs(dx * b.c - dz * b.s) - b.hx), Math.max(0, Math.abs(dx * b.s + dz * b.c) - b.hz))
}

const flat = (p, r, b) => p.x + r > b.x0 && p.x - r < b.x1 && p.z + r > b.z0 && p.z - r < b.z1
const overlaps = (p, r, h, b) => p.y + h > b.y0 && p.y < b.y1 && flat(p, r, b) && (b.c === undefined || away(b, p.x, p.z) < r)

const probe = { x: 0, y: 0, z: 0 }

// slides a round body out of a turned box
function pushOut(body, b) {
  const { position: p, velocity: v, radius: r } = body
  const [dx, dz] = [p.x - b.mx, p.z - b.mz]
  const [lx, lz] = [dx * b.c - dz * b.s, dx * b.s + dz * b.c]
  const [qx, qz] = [Math.max(-b.hx, Math.min(b.hx, lx)), Math.max(-b.hz, Math.min(b.hz, lz))]
  let [nx, nz] = [lx - qx, lz - qz]
  let d = Math.hypot(nx, nz)
  let out = r - d
  if (d > 1e-6) {
    nx /= d
    nz /= d
  } else {
    const [ox, oz] = [b.hx - Math.abs(lx), b.hz - Math.abs(lz)]
    ;[nx, nz] = ox < oz ? [Math.sign(lx) || 1, 0] : [0, Math.sign(lz) || 1]
    out = r + Math.min(ox, oz)
  }
  const [wx, wz] = [nx * b.c + nz * b.s, -nx * b.s + nz * b.c]
  p.x += wx * (out + SKIN)
  p.z += wz * (out + SKIN)
  d = v.x * wx + v.z * wz
  if (d < 0) {
    v.x -= wx * d
    v.z -= wz * d
  }
}

// body: { position, velocity, radius, height, grounded }
export function moveBody(body, dt, boxes, stepHeight = 0) {
  const { position: p, velocity: v, radius: r, height: h } = body
  const wasGrounded = body.grounded
  body.grounded = false
  const climb = (b) => {
    if (!wasGrounded || b.y1 - p.y > stepHeight) return false
    probe.x = p.x
    probe.y = b.y1 + SKIN
    probe.z = p.z
    if (boxes.some((o) => overlaps(probe, r, h, o))) return false
    p.y = probe.y
    return true
  }

  const parts = Math.max(1, Math.ceil((Math.hypot(v.x, v.z) * dt) / STRIDE))
  for (let k = 0; k < parts; k++) {
    for (const [axis, lo, hi] of [['x', 'x0', 'x1'], ['z', 'z0', 'z1']]) {
      const step = (v[axis] * dt) / parts
      if (step === 0) continue
      p[axis] += step
      for (const b of boxes) {
        if (b.c !== undefined || !overlaps(p, r, h, b) || climb(b)) continue
        p[axis] = step > 0 ? b[lo] - r - SKIN : b[hi] + r + SKIN
        v[axis] = 0
      }
    }
    // twice, the second round settles corners between two houses
    for (let i = 0; i < 2; i++) for (const b of boxes) if (b.c !== undefined && overlaps(p, r, h, b) && !climb(b)) pushOut(body, b)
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

let near = 0
let far = 0
const slab = (o, d, lo, hi) => {
  if (Math.abs(d) < 1e-8) return o >= lo && o <= hi
  let t0 = (lo - o) / d
  let t1 = (hi - o) / d
  if (t0 > t1) [t0, t1] = [t1, t0]
  if (t0 > near) near = t0
  if (t1 < far) far = t1
  return near <= far
}
export function rayBox(o, d, b) {
  near = 0
  far = Infinity
  if (!slab(o.y, d.y, b.y0, b.y1)) return -1
  if (b.c === undefined) return slab(o.x, d.x, b.x0, b.x1) && slab(o.z, d.z, b.z0, b.z1) ? near : -1
  const [dx, dz] = [o.x - b.mx, o.z - b.mz]
  return slab(dx * b.c - dz * b.s, d.x * b.c - d.z * b.s, -b.hx, b.hx) && slab(dx * b.s + dz * b.c, d.x * b.s + d.z * b.c, -b.hz, b.hz) ? near : -1
}
