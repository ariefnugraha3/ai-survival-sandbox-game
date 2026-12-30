import { ITEMS } from '../data/items.js'

const TAU = Math.PI * 2

// each icon is drawn on a 64 unit grid with the item colour as fill
const shapes = {
  plate: (c) => { c.poly([10, 22, 40, 12, 54, 34, 24, 48]); c.dot(20, 26, 2.5); c.dot(42, 20, 2.5); c.dot(44, 34, 2.5); c.dot(26, 40, 2.5) },
  coil: (c) => { for (let i = 0; i < 4; i++) c.ring(32, 20 + i * 8, 17, 6, 4) },
  battery: (c) => { c.box(16, 18, 32, 36); c.box(26, 11, 12, 8); c.dark(22, 26, 20, 4); c.dark(22, 34, 20, 4); c.dark(22, 42, 20, 4) },
  valve: (c) => { c.ring(32, 32, 19, 19, 6); c.line(32, 14, 32, 50, 5); c.line(14, 32, 50, 32, 5) },
  chip: (c) => { c.box(17, 17, 30, 30); c.dark(24, 24, 16, 16); for (let i = 0; i < 4; i++) { c.box(10, 19 + i * 7, 6, 3); c.box(48, 19 + i * 7, 6, 3) } },
  tank: (c) => { c.box(20, 18, 24, 36); c.box(27, 9, 10, 9); c.dark(20, 30, 24, 8) },
  can: (c) => { c.box(16, 14, 32, 38); c.dark(16, 24, 32, 16); c.box(26, 28, 12, 8) },
  bottle: (c) => { c.poly([26, 8, 38, 8, 38, 18, 46, 27, 46, 56, 18, 56, 18, 27, 26, 18]); c.dark(18, 34, 28, 11) },
  cross: (c) => { c.box(11, 18, 42, 34); c.dark(28, 23, 8, 24); c.dark(20, 31, 24, 8) },
  filter: (c) => { c.disc(32, 32, 21); c.hole(32, 32, 14); c.disc(32, 32, 9); c.box(28, 8, 8, 8) },
  crowbar: (c) => { c.line(14, 54, 46, 18, 7); c.line(46, 18, 55, 24, 7) },
  welder: (c) => { c.box(12, 24, 28, 14); c.poly([16, 38, 28, 38, 24, 56, 14, 56]); c.box(40, 28, 10, 6); c.disc(56, 31, 4) },
  scanner: (c) => { c.box(16, 22, 32, 32); c.dark(21, 27, 22, 14); c.line(42, 22, 50, 8, 3); c.dot(50, 8, 4) },
  mask: (c) => { c.disc(32, 26, 18); c.dark(18, 19, 11, 9); c.dark(35, 19, 11, 9); c.disc(20, 46, 8); c.disc(44, 46, 8) },
  silencer: (c) => { c.box(8, 25, 48, 14); c.dark(16, 25, 3, 14); c.dark(26, 25, 3, 14); c.dark(36, 25, 3, 14) },
  gun: (c) => { c.box(12, 20, 40, 12); c.poly([36, 32, 48, 32, 52, 52, 40, 52]); c.dark(16, 24, 14, 3) },
  smg: (c) => { c.box(8, 22, 46, 12); c.box(26, 34, 8, 22); c.poly([42, 34, 50, 34, 54, 48, 46, 48]) },
  rifle: (c) => { c.box(4, 26, 56, 8); c.box(22, 20, 14, 5); c.poly([28, 34, 36, 34, 32, 52, 24, 52]); c.poly([46, 34, 60, 34, 60, 44]) },
  shotgun: (c) => { c.box(4, 24, 44, 5); c.box(4, 31, 44, 5); c.poly([46, 24, 60, 34, 60, 46, 44, 36]); c.dark(14, 31, 14, 5) },
  rpg: (c) => { c.box(16, 26, 44, 11); c.poly([4, 31, 16, 22, 16, 41]); c.box(34, 37, 6, 14) },
  ammo: (c) => { for (let i = 0; i < 3; i++) { c.box(13 + i * 14, 26, 9, 26); c.poly([13 + i * 14, 25, 17.5 + i * 14, 13, 22 + i * 14, 25]) } },
  floor: (c) => { c.poly([32, 18, 58, 32, 32, 46, 6, 32]); c.line(19, 25, 45, 39, 2, true); c.line(45, 25, 19, 39, 2, true) },
  wall: (c) => { c.box(10, 12, 44, 42); c.dark(10, 26, 44, 2); c.dark(10, 40, 44, 2); c.dark(30, 12, 2, 14); c.dark(20, 28, 2, 12); c.dark(42, 28, 2, 12) },
  door: (c) => { c.box(17, 8, 30, 48); c.dot(41, 33, 3) },
  window: (c) => { c.box(9, 12, 46, 42); c.dark(16, 21, 32, 20); c.box(25, 21, 3, 20); c.box(36, 21, 3, 20) },
  stairs: (c) => c.poly([8, 54, 8, 44, 20, 44, 20, 33, 32, 33, 32, 22, 44, 22, 44, 11, 56, 11, 56, 54]),
  fence: (c) => { for (const x of [10, 24, 38, 52]) c.box(x - 2, 16, 5, 38); c.box(6, 24, 52, 4); c.box(6, 38, 52, 4) },
  turret: (c) => { c.box(20, 16, 22, 16); c.box(42, 20, 16, 6); c.poly([28, 32, 36, 32, 46, 56, 18, 56]) },
  bench: (c) => { c.box(6, 28, 52, 8); c.box(11, 36, 6, 20); c.box(47, 36, 6, 20); c.box(36, 16, 13, 12) },
  generator: (c) => { c.box(8, 22, 48, 28); c.poly([34, 10, 20, 34, 30, 34, 27, 52, 44, 28, 34, 28], '#1b1410') },
  emp: (c) => { c.ring(32, 34, 22, 22, 3); c.ring(32, 34, 14, 14, 3); c.poly([35, 12, 24, 36, 32, 36, 28, 56, 42, 30, 34, 30]) },
  steam: (c) => { c.box(12, 46, 40, 9); for (const x of [20, 32, 44]) c.line(x, 42, x + 3, 12, 4) },
}

function brush(ctx, color) {
  const dark = 'rgba(12,14,16,0.82)'
  const fill = (style = color) => { ctx.fillStyle = style; ctx.fill() }
  return {
    box: (x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h) },
    dark: (x, y, w, h) => { ctx.fillStyle = dark; ctx.fillRect(x, y, w, h) },
    dot: (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fill(dark) },
    disc: (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fill() },
    hole: (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fill(dark) },
    ring: (x, y, rx, ry, w) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke() },
    line: (x0, y0, x1, y1, w, isDark) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.strokeStyle = isDark ? dark : color; ctx.stroke() },
    poly: (p, style) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); fill(style) },
  }
}

export function createIcons(textures, size) {
  for (const [id, item] of Object.entries(ITEMS)) {
    const key = `icon_${id}`
    if (textures.exists(key)) textures.remove(key)
    const tex = textures.createCanvas(key, size, size)
    const ctx = tex.getContext()
    ctx.scale(size / 64, size / 64)
    ctx.shadowColor = 'rgba(0,0,0,0.7)'
    ctx.shadowBlur = 3
    ctx.shadowOffsetY = 1
    shapes[item.icon](brush(ctx, item.color))
    tex.refresh()
  }
}
