export const FONT = '"Bahnschrift", "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif'

export const C = {
  panel: 0x0c1013,
  edge: 0x3a444b,
  slot: 0x161c20,
  amber: 0xffa53a,
  text: '#e6e2d8',
  dim: '#8d979c',
  amberText: '#ffb95e',
  good: '#8fe08a',
  bad: '#ff7a66',
  info: '#8fd0e8',
}

export const label = (scene, x, y, text, size, color = C.text, extra = {}) =>
  scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${Math.round(size)}px`, color, ...extra })

// flat plate with one cut corner, used by every panel and button
export function plate(g, x, y, w, h, cut, fill, alpha, line = null, width = 1) {
  const points = [{ x, y }, { x: x + w - cut, y }, { x: x + w, y: y + cut }, { x: x + w, y: y + h }, { x: x + cut, y: y + h }, { x, y: y + h - cut }]
  g.fillStyle(fill, alpha).fillPoints(points, true)
  if (line !== null) g.lineStyle(width, line, 1).strokePoints(points, true, true)
  return g
}

export function button(scene, x, y, w, h, text, onClick, { size = h * 0.44, enabled = true, active = false } = {}) {
  const box = scene.add.container(x, y)
  const g = scene.add.graphics()
  const t = label(scene, w / 2, h / 2, text, size, enabled ? C.text : C.dim).setOrigin(0.5)
  const paint = (hover) => {
    g.clear()
    plate(g, 0, 0, w, h, h * 0.25, hover && enabled ? 0x2c241a : C.slot, 0.95, active || (hover && enabled) ? C.amber : C.edge, Math.max(1, h * 0.03))
  }
  paint(false)
  box.add([g, t])
  if (enabled) {
    const zone = scene.add.zone(0, 0, w, h).setOrigin(0).setInteractive({ useHandCursor: true })
    zone.on('pointerover', () => paint(true))
    zone.on('pointerout', () => paint(false))
    zone.on('pointerdown', () => onClick())
    box.add(zone)
  }
  return box
}
