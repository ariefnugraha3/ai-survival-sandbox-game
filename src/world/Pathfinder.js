import { SIZE, cellMid, toCell } from './grid.js'

const N = SIZE * SIZE
const cost = new Float32Array(N)
const from = new Int32Array(N)
const stamp = new Uint32Array(N)
// eight entries for every node that may be opened
const HEAP = 1 << 17
const heapNode = new Int32Array(HEAP)
const heapKey = new Float32Array(HEAP)
let run = 0
let size = 0

function push(node, key) {
  if (size === HEAP) return
  let i = size++
  while (i > 0) {
    const up = (i - 1) >> 1
    if (heapKey[up] <= key) break
    heapKey[i] = heapKey[up]
    heapNode[i] = heapNode[up]
    i = up
  }
  heapKey[i] = key
  heapNode[i] = node
}

function pop() {
  const top = heapNode[0]
  const key = heapKey[--size]
  const node = heapNode[size]
  let i = 0
  while (true) {
    let kid = i * 2 + 1
    if (kid >= size) break
    if (kid + 1 < size && heapKey[kid + 1] < heapKey[kid]) kid++
    if (heapKey[kid] >= key) break
    heapKey[i] = heapKey[kid]
    heapNode[i] = heapNode[kid]
    i = kid
  }
  heapKey[i] = key
  heapNode[i] = node
  return top
}

// straight steps first, the diagonals after them name the two they lie between
const DX = [1, -1, 0, 0, 1, 1, -1, -1]
const DZ = [0, 0, 1, -1, 1, -1, 1, -1]
const ALONG_X = [0, 0, 0, 0, 0, 0, 1, 1]
const ALONG_Z = [0, 0, 0, 0, 2, 3, 2, 3]
const straight = new Float32Array(4)

// grid a*. when the goal is sealed off it returns the way to the closest cell it could reach
export function findPath(world, sx, sz, tx, tz, fly, limit = 1600) {
  const ax = toCell(sx)
  const az = toCell(sz)
  const bx = toCell(tx)
  const bz = toCell(tz)
  if (Math.min(ax, az, bx, bz) < 0 || Math.max(ax, az, bx, bz) >= SIZE) return { points: [], complete: false }
  const start = az * SIZE + ax
  const goal = bz * SIZE + bx
  const guess = (x, z) => {
    const dx = Math.abs(x - bx)
    const dz = Math.abs(z - bz)
    return Math.max(dx, dz) + 0.414 * Math.min(dx, dz)
  }

  run++
  size = 0
  stamp[start] = run
  cost[start] = 0
  from[start] = -1
  push(start, guess(ax, az))
  let best = start
  let bestGuess = guess(ax, az)

  while (size && limit-- > 0) {
    const node = pop()
    const x = node % SIZE
    const z = (node / SIZE) | 0
    const g = guess(x, z)
    if (g < bestGuess) {
      bestGuess = g
      best = node
    }
    if (node === goal) break
    straight.fill(-1)
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k]
      const nz = z + DZ[k]
      if (nx < 0 || nz < 0 || nx >= SIZE || nz >= SIZE) continue
      const next = nz * SIZE + nx
      // no step is cheaper than this, so most cells are settled without looking at the city
      if (stamp[next] === run && cost[next] <= cost[node] + (k < 4 ? 1 : 1.414)) continue
      let c
      if (k < 4) {
        c = straight[k] = world.stepCost(x, z, nx, nz, fly)
        // a blocked goal (generator, turret) still counts as reached from next to it
        if (!c && next === goal && !world.edgeBetween(x, z, nx, nz)) c = 1
      } else {
        // diagonals may not cut corners
        const a = ALONG_X[k]
        const b = ALONG_Z[k]
        if (straight[a] < 0) straight[a] = world.stepCost(x, z, nx, z, fly)
        if (straight[a] !== 1) continue
        if (straight[b] < 0) straight[b] = world.stepCost(x, z, x, nz, fly)
        const clear = straight[b] === 1 && world.stepCost(nx, z, nx, nz, fly) === 1 && world.stepCost(x, nz, nx, nz, fly) === 1
        c = clear ? 1.414 : 0
      }
      if (!c) continue
      const total = cost[node] + c
      if (stamp[next] === run && cost[next] <= total) continue
      stamp[next] = run
      cost[next] = total
      from[next] = node
      push(next, total + guess(nx, nz))
    }
  }

  const points = []
  for (let n = best; n !== start && n >= 0; n = from[n]) points.push({ x: cellMid(n % SIZE), z: cellMid((n / SIZE) | 0) })
  return { points: points.reverse(), complete: best === goal }
}
