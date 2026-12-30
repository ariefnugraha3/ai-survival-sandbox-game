import { CANVAS, Game, Scale } from 'phaser'
import { HudScene } from './HudScene.js'
import { MenuScene } from './MenuScene.js'
import { createIcons } from './icons.js'

const metrics = (g) => {
  const dpr = g.quality.name === 'rendah' ? 1 : Math.min(devicePixelRatio, 2)
  return { dpr, S: dpr * Math.min(1.6, Math.max(0.62, Math.min(innerWidth / 1280, innerHeight / 720))) }
}

// a 2d canvas avoids a second webgl context; the frame cap keeps the overlay cheap
export function createHud(g, parent) {
  const first = metrics(g)
  const hud = new Game({
    type: CANVAS,
    parent,
    transparent: true,
    banner: false,
    audio: { noAudio: true },
    fps: { limit: g.quality.hudFps },
    input: { keyboard: false, touch: false, gamepad: false, mouse: { preventDefaultWheel: false } },
    scale: { mode: Scale.NONE, width: innerWidth * first.dpr, height: innerHeight * first.dpr, zoom: 1 / first.dpr },
    scene: [],
  })
  let ready = false
  const apply = () => {
    const { dpr, S } = metrics(g)
    hud.registry.set('S', S)
    hud.scale.setZoom(1 / dpr)
    hud.scale.resize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr))
    if (!ready) return
    createIcons(hud.textures, Math.ceil(56 * S))
    for (const key of ['hud', 'menu']) hud.scene.getScene(key).scene.restart()
  }
  hud.events.once('ready', () => {
    hud.registry.set('S', first.S)
    createIcons(hud.textures, Math.ceil(56 * first.S))
    hud.scene.add('hud', new HudScene(g), true)
    hud.scene.add('menu', new MenuScene(g), true)
    ready = true
  })
  return { resize: apply }
}
