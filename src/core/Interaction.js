import { ITEMS } from '../data/items.js'
import { LOOT } from '../data/loot.js'
import { WELD } from '../data/weapons.js'

const REACH = 3.2
const TAKE_BACK = 1.1

// everything behind the E key: tap for actions, hold to dismantle
export class Interaction {
  constructor(g) {
    this.g = g
    this.clear()
  }

  clear() {
    this.target = null
    this.progress = 0
    this.pulse = 0
    this.prompt = null
    this.armed = false
  }

  find() {
    const { player, world, loot } = this.g
    const ray = world.raycast(player.eye, player.dir, REACH)
    const item = loot.aim(player.eye, player.dir)
    if (item) return { kind: 'loot', ref: item }
    if (ray.owner?.piece) return { kind: 'piece', ref: ray.owner.piece }
    if (ray.ground || !ray.hit) {
      // traps have no collider, so look at the cell under the crosshair
      const x = player.eye.x + player.dir.x * ray.t
      const z = player.eye.z + player.dir.z * ray.t
      for (const p of this.g.build.pieces.values()) if ((p.type === 'emp' || p.type === 'steamtrap') && Math.hypot(p.x - x, p.z - z) < 0.9) return { kind: 'piece', ref: p }
    }
    return null
  }

  plan(target) {
    const { inventory, state, build } = this.g
    if (target.kind === 'loot') {
      const def = LOOT[target.ref.t]
      const cutter = inventory.has('welder') && state.get('battery') > 1
      const fast = def.fast === 'welder' && cutter
      if (def.tool && !fast && (def.tool === 'welder' ? !cutter : !inventory.has(def.tool))) {
        const why = def.tool === 'welder' && inventory.has('welder') ? 'baterai habis' : `butuh ${ITEMS[def.tool].name}`
        return { text: `${def.name} (${why})`, locked: true }
      }
      const tool = fast ? 'welder' : def.tool
      return { text: `Tahan E: bongkar ${def.name}`, hold: fast ? def.time / 3 : def.time, tool, noise: def.noise, done: () => this.g.loot.collect(target.ref) }
    }
    const p = target.ref
    const name = ITEMS[p.type].name
    const back = inventory.has('crowbar') ? { hold: TAKE_BACK, tool: 'crowbar', noise: 10, done: () => build.remove(p) } : {}
    const tail = back.hold ? '   (tahan: bongkar)' : ''
    if (p.type === 'door') return { text: `E: ${p.open ? 'tutup & kunci' : 'buka'} pintu${tail}`, tap: () => build.toggleDoor(p), ...back }
    if (p.type === 'workbench') return { text: `E: pakai ${name}${tail}`, tap: () => this.g.openInventory(), ...back }
    if (p.type === 'generator') {
      if (p.hp <= 0) return { text: 'E: perbaiki generator (3 Scrap Metal, 1 Copper Wire)', tap: () => build.repair() }
      return {
        text: `E: ${p.on ? 'matikan' : 'nyalakan'} generator, kondisi ${Math.ceil(p.hp)}%${tail}`,
        tap: () => {
          p.on = !p.on
          this.g.audio.ui('click')
        },
        ...back,
      }
    }
    return back.hold ? { text: `Tahan E: bongkar ${name}`, ...back } : null
  }

  update(dt, input, active) {
    const down = active && input.keys.has('KeyE')
    if (!active) return this.clear()
    if (!down || !this.target) this.target = this.find()
    const plan = this.target && this.plan(this.target)
    this.prompt = plan?.text ?? null
    this.locked = !!plan?.locked
    this.ratio = 0
    if (input.pressed.has('KeyE')) {
      this.armed = true
      this.held = 0
      if (plan?.locked) this.g.audio.ui('bad')
      if (plan?.tap && !plan.hold) {
        this.armed = false
        plan.tap()
      }
    }
    if (!plan || !this.armed) return
    if (!down) {
      this.armed = false
      if (plan.tap && this.held < 0.3) plan.tap()
      this.progress = 0
      return
    }
    this.held += dt
    if (!plan.hold || (plan.tap && this.held < 0.3)) return
    const { player } = this.g
    if (Math.hypot(this.target.ref.x - player.eye.x, this.target.ref.z - player.eye.z) > 4.2) {
      this.armed = false
      this.target = null
      this.progress = 0
      return
    }
    this.progress += dt
    this.ratio = Math.min(1, this.progress / plan.hold)
    this.work(dt, plan)
    if (this.progress < plan.hold) return
    this.armed = false
    this.progress = 0
    this.target = null
    this.prompt = null
    plan.done()
  }

  work(dt, plan) {
    const { g, target } = this
    const { ref } = target
    if (plan.tool === 'welder') g.state.add('battery', -WELD.drain * dt)
    this.pulse -= dt
    if (this.pulse > 0) return
    const weld = plan.tool === 'welder'
    this.pulse = weld ? 0.08 : 0.42
    const at = { x: ref.x + (g.player.eye.x - ref.x) * 0.25, y: (ref.y ?? 0) + 0.9, z: ref.z + (g.player.eye.z - ref.z) * 0.25 }
    weld ? g.audio.weld(at) : g.audio.clang(at, plan.tool ? 0.16 : 0.07)
    g.fx.sparks(at.x, at.y, at.z, weld ? 4 : plan.tool ? 5 : 1)
    if (weld) g.fx.flash(at.x, at.y, at.z, [1, 1.7, 3.4], 7, 0.09)
    g.player.shake = Math.max(g.player.shake, 0.03)
    g.weapons.swing = weld ? 0 : 0.5
    if (plan.noise) g.noise(ref.x, ref.z, plan.noise * (g.weapons.quiet ? 0.5 : 1))
  }
}
