import { Game } from './core/Game.js'
import { createHud } from './ui/createHud.js'

const game = new Game(document.querySelector('#world'))
const hud = createHud(game, 'hud')

let queued = 0
addEventListener('resize', () => {
  game.resize()
  clearTimeout(queued)
  queued = setTimeout(hud.resize, 120)
})

document.querySelector('#boot').remove()
game.renderer.setAnimationLoop((time) => game.frame(time))
if (import.meta.env.DEV) window.__game = game
