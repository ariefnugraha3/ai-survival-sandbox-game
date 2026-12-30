const CAPTURED = new Set(['Tab', 'Space', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'KeyF', 'KeyR', 'KeyE'])

export class Input {
  constructor(element) {
    this.element = element
    this.keys = new Set()
    this.pressed = new Set()
    this.buttons = new Set()
    this.clicked = new Set()
    this.dx = 0
    this.dy = 0
    this.wheel = 0
    this.onKey = null
    this.onUnlock = null

    addEventListener('keydown', (e) => {
      if (CAPTURED.has(e.code) && !e.ctrlKey && !e.metaKey) e.preventDefault()
      if (e.repeat) return
      this.onKey?.(e.code)
      if (!this.locked) return
      this.keys.add(e.code)
      this.pressed.add(e.code)
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.release())
    addEventListener('contextmenu', (e) => e.preventDefault())
    document.addEventListener('mousemove', (e) => {
      // chrome sometimes reports one huge jump, drop it
      if (!this.locked || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return
      this.dx += e.movementX
      this.dy += e.movementY
    })
    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return
      this.buttons.add(e.button)
      this.clicked.add(e.button)
    })
    document.addEventListener('mouseup', (e) => this.buttons.delete(e.button))
    addEventListener('wheel', (e) => this.locked && (this.wheel += Math.sign(e.deltaY)), { passive: true })
    document.addEventListener('pointerlockchange', () => {
      this.release()
      if (!this.locked) this.onUnlock?.()
    })
  }

  get locked() {
    return document.pointerLockElement === this.element
  }

  // chrome refuses a new lock for about a second after esc, so keep trying briefly
  async lock(tries = 6) {
    for (let i = 0; i < tries && !this.locked; i++) {
      try {
        await this.element.requestPointerLock()
        return true
      } catch {
        await new Promise((r) => setTimeout(r, 350))
      }
    }
    return this.locked
  }

  unlock() {
    if (this.locked) document.exitPointerLock()
  }

  release() {
    this.keys.clear()
    this.buttons.clear()
    this.endFrame()
  }

  axis(plus, minus) {
    return Number(this.keys.has(plus)) - Number(this.keys.has(minus))
  }

  endFrame() {
    this.pressed.clear()
    this.clicked.clear()
    this.dx = this.dy = this.wheel = 0
  }
}
