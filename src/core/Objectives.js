const STEPS = [
  ['Kumpulkan 3 Scrap Metal (tahan E di tumpukan rongsokan)', (g) => g.inventory.count('scrap') >= 3 || g.inventory.has('crowbar')],
  ['Rakit Linggis Baja (Tab)', (g) => g.inventory.has('crowbar')],
  ['Keluar gerbang, cari Copper Wire dan Battery Cell', (g) => (g.inventory.count('copper') >= 3 && g.inventory.has('battery')) || !!g.build.generator],
  ['Rakit dan pasang Generator Utama di Sektor Fondasi', (g) => !!g.build.generator],
  ['Ambil Steam Valve di Distrik Turbin, lalu pasang Workbench', (g) => [...g.build.pieces.values()].some((p) => p.type === 'workbench')],
  ['Rakit Pistol dan pelurunya di Workbench', (g) => ['pistol', 'smg', 'rifle', 'shotgun', 'rpg'].some((w) => g.inventory.has(w))],
  ['Pagari generator dengan dinding dan pintu, lalu bertahan dari satu gelombang', (g) => g.cycle.wave >= 1 && g.cycle.phase === 'calm'],
  ['Rakit AutoTurret untuk menjaga markas', (g) => [...g.build.pieces.values()].some((p) => p.type === 'turret')],
  ['Bertahan selama mungkin dan jelajahi ketiga distrik', () => false],
]

export class Objectives {
  constructor(g) {
    this.g = g
    this.step = 0
  }

  reset(step = 0) {
    this.step = step
  }

  get text() {
    return STEPS[this.step][0]
  }

  update() {
    if (!STEPS[this.step][1](this.g)) return
    this.step++
    this.g.audio.ui('craft')
  }
}
