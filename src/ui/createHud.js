import { CANVAS, Game, Scale } from 'phaser'
import { Gauges } from './gauges.js'
import { HudScene } from './HudScene.js'
import { MenuScene } from './MenuScene.js'
import { createIcons } from './icons.js'

const metrics = (g) => {
  const dpr = g.quality.post ? Math.min(devicePixelRatio, 2) : 1
  return { dpr, S: dpr * Math.min(1.6, Math.max(0.62, Math.min(innerWidth / 1280, innerHeight / 720))) }
}

// a 2d canvas avoids a second webgl context
export function createHud(g, parent) {
  const first = metrics(g)
  const host = document.getElementById(parent)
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
  const scene = new HudScene(g, new Gauges(g, host))
  let ready = false
  // while playing the overlay is only drawn when something on it changed
  const step = hud.step.bind(hud)
  hud.step = (time, delta) => {
    if (!ready || g.mode !== 'play' || !scene.mapAt || scene.poll(delta)) step(time, delta)
  }
  const measure = () => {
    const { dpr, S } = metrics(g)
    hud.registry.set('S', S)
    hud.registry.set('dpr', dpr)
    return { dpr, S }
  }
  const apply = () => {
    const { dpr, S } = measure()
    hud.scale.setZoom(1 / dpr)
    hud.scale.resize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr))
    if (!ready) return
    createIcons(hud.textures, Math.ceil(56 * S))
    for (const key of ['hud', 'menu']) hud.scene.getScene(key).scene.restart()
    scene.mapAt = null
  }
  hud.events.once('ready', () => {
    const { S } = measure()
    createIcons(hud.textures, Math.ceil(56 * S))
    hud.scene.add('hud', scene, true)
    hud.scene.add('menu', new MenuScene(g), true)
    ready = true
  })
  return { resize: apply }
}
