const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

// every sound is synthesised, there are no audio files
export class AudioEngine {
  constructor() {
    this.volume = 0.7
    this.voices = 0
  }

  // must be called from a user gesture
  start() {
    if (this.ctx) return this.ctx.resume()
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
    this.master = ctx.createGain()
    this.master.gain.value = this.volume
    const limiter = ctx.createDynamicsCompressor()
    this.master.connect(limiter).connect(ctx.destination)

    const buffer = (this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate))
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.startAmbience()
    this.generator = this.loop(52, 'sawtooth', 260)
    this.robots = Array.from({ length: 4 }, () => this.loop(110, 'square', 700))
  }

  setVolume(v) {
    this.volume = v
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05)
  }

  startAmbience() {
    const { ctx } = this
    this.ambience = ctx.createGain()
    this.ambience.gain.value = 0.16
    this.ambience.connect(this.master)
    for (const [f, type, gain] of [[38, 'sawtooth', 0.4], [38.4, 'sawtooth', 0.4], [57, 'triangle', 0.35]]) {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.value = f
      const low = ctx.createBiquadFilter()
      low.frequency.value = 120
      const g = ctx.createGain()
      g.gain.value = gain
      osc.connect(low).connect(g).connect(this.ambience)
      osc.start()
    }
    const wind = ctx.createBufferSource()
    wind.buffer = this.noiseBuffer
    wind.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 240
    band.Q.value = 0.6
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.07
    const depth = ctx.createGain()
    depth.gain.value = 130
    lfo.connect(depth).connect(band.frequency)
    lfo.start()
    const g = ctx.createGain()
    g.gain.value = 0.32
    wind.connect(band).connect(g).connect(this.ambience)
    wind.start()
  }

  panner(x, y, z) {
    const p = this.ctx.createPanner()
    p.panningModel = 'equalpower'
    p.distanceModel = 'inverse'
    p.refDistance = 4
    p.rolloffFactor = 1.3
    p.positionX.value = x
    p.positionY.value = y
    p.positionZ.value = z
    return p
  }

  loop(freq, type, cut) {
    const { ctx } = this
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = freq
    const low = ctx.createBiquadFilter()
    low.frequency.value = cut
    const gain = ctx.createGain()
    gain.gain.value = 0
    const pan = this.panner(0, 0, 0)
    osc.connect(low).connect(gain).connect(pan).connect(this.master)
    osc.start()
    return { osc, gain, pan }
  }

  setLoop(loop, source, gain, freq) {
    const t = this.ctx.currentTime
    loop.gain.gain.setTargetAtTime(source ? gain : 0, t, 0.12)
    if (!source) return
    loop.pan.positionX.setTargetAtTime(source.x, t, 0.05)
    loop.pan.positionY.setTargetAtTime(source.y, t, 0.05)
    loop.pan.positionZ.setTargetAtTime(source.z, t, 0.05)
    if (freq) loop.osc.frequency.setTargetAtTime(freq, t, 0.08)
  }

  listen(eye, dir, generator, robots) {
    if (!this.ctx) return
    const l = this.ctx.listener
    if (l.positionX) {
      l.positionX.value = eye.x
      l.positionY.value = eye.y
      l.positionZ.value = eye.z
      l.forwardX.value = dir.x
      l.forwardY.value = dir.y
      l.forwardZ.value = dir.z
    } else {
      l.setPosition(eye.x, eye.y, eye.z)
      l.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0)
    }
    this.setLoop(this.generator, generator, 0.5)
    this.robots.forEach((loop, i) => {
      const e = robots[i]
      this.setLoop(loop, e?.pos, e?.type === 'drone' ? 0.07 : 0.16, e ? (e.type === 'drone' ? 170 : 58) * (e.state === 'chase' ? 1.35 : 1) : 0)
    })
  }

  out(at) {
    if (!at) return this.master
    const p = this.panner(at.x, at.y ?? 1, at.z)
    p.connect(this.master)
    return p
  }

  noise(at, { gain = 0.4, time = 0.2, type = 'lowpass', from = 2000, to = from, q = 0.8, delay = 0, attack = 0.002 }) {
    if (!this.ctx || this.voices > 26) return
    const t = this.ctx.currentTime + delay
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + time)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(gain, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0008, t + time)
    src.connect(filter).connect(g).connect(this.out(at))
    this.voice(src, t, time, Math.random())
  }

  tone(at, { gain = 0.3, time = 0.2, type = 'sine', from = 440, to = from, delay = 0, attack = 0.003 }) {
    if (!this.ctx || this.voices > 26) return
    const t = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(gain, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0008, t + time)
    osc.connect(g).connect(this.out(at))
    this.voice(osc, t, time)
  }

  voice(node, t, time, offset) {
    this.voices++
    node.onended = () => this.voices--
    offset === undefined ? node.start(t) : node.start(t, offset)
    node.stop(t + time + 0.02)
  }

  shot(weapon, at, quiet) {
    const k = quiet ? 0.4 : 1
    const body = { pistol: [0.5, 0.16, 2600, 150], smg: [0.36, 0.1, 3200, 180], rifle: [0.55, 0.18, 2900, 120], shotgun: [0.85, 0.34, 1900, 85], rpg: [0.8, 0.6, 1300, 60], turret: [0.3, 0.1, 3400, 200] }[weapon]
    const [gain, time, from, thump] = body
    this.noise(at, { gain: gain * k, time, from: quiet ? from * 0.45 : from, to: 260 })
    this.tone(at, { gain: gain * 0.8 * k, time: time * 0.8, type: 'triangle', from: thump, to: 38 })
    if (weapon !== 'turret') this.noise(at, { gain: 0.07 * k, time: time * 4, from: 900, to: 180, delay: 0.05 })
  }

  explosion(at) {
    this.noise(at, { gain: 1.2, time: 1.3, from: 1500, to: 60 })
    this.tone(at, { gain: 1, time: 0.9, from: 95, to: 24 })
    this.noise(at, { gain: 0.3, time: 2.4, from: 500, to: 70, delay: 0.12 })
  }

  step(at, run) {
    this.noise(at, { gain: run ? 0.13 : 0.075, time: 0.09, from: 850 + Math.random() * 400, to: 180 })
    this.tone(at, { gain: 0.05, time: 0.12, type: 'triangle', from: 210 + Math.random() * 60, to: 120 })
  }

  clang(at, gain = 0.25) {
    for (const f of [420, 1130, 1870]) this.tone(at, { gain: gain * (300 / f + 0.2), time: 0.25 + Math.random() * 0.2, type: 'square', from: f * (0.9 + Math.random() * 0.2), to: f * 0.92 })
    this.noise(at, { gain, time: 0.08, from: 4200, to: 1500 })
  }

  weld(at) {
    this.noise(at, { gain: 0.16, time: 0.12, type: 'bandpass', from: 5200, to: 3600, q: 1.5 })
  }

  laser(at) {
    this.tone(at, { gain: 0.3, time: 0.22, type: 'sawtooth', from: 1500, to: 260 })
    this.noise(at, { gain: 0.14, time: 0.14, type: 'highpass', from: 3000 })
  }

  charge(at) {
    this.tone(at, { gain: 0.14, time: 0.42, type: 'square', from: 320, to: 1300, attack: 0.1 })
  }

  steam(at) {
    this.noise(at, { gain: 0.3, time: 1.5, type: 'highpass', from: 2400, to: 3400, attack: 0.06 })
  }

  alert(at) {
    this.tone(at, { gain: 0.2, time: 0.12, type: 'square', from: 880 })
    this.tone(at, { gain: 0.2, time: 0.16, type: 'square', from: 1320, delay: 0.13 })
  }

  emp(at) {
    this.tone(at, { gain: 0.6, time: 0.9, type: 'sawtooth', from: 1800, to: 40 })
    this.noise(at, { gain: 0.4, time: 0.6, type: 'bandpass', from: 4000, to: 200 })
  }

  hurt() {
    this.noise(null, { gain: 0.35, time: 0.16, from: 900, to: 200 })
    this.tone(null, { gain: 0.28, time: 0.2, type: 'triangle', from: 170, to: 70 })
  }

  ui(kind) {
    const f = { click: [700, 900], craft: [520, 1040], bad: [220, 160], pick: [880, 1320], place: [300, 180] }[kind]
    this.tone(null, { gain: 0.1, time: 0.09, type: 'triangle', from: f[0], to: f[1] })
    if (kind === 'craft') this.tone(null, { gain: 0.1, time: 0.14, type: 'triangle', from: 1040, to: 1560, delay: 0.09 })
  }

  siren() {
    this.tone(null, { gain: 0.13, time: 1.1, type: 'sawtooth', from: 330, to: 560, attack: 0.3 })
    this.tone(null, { gain: 0.13, time: 1.1, type: 'sawtooth', from: 560, to: 330, attack: 0.1, delay: 1.1 })
  }

  shift() {
    this.noise(null, { gain: 0.9, time: 4.5, from: 260, to: 50, attack: 0.5 })
    this.tone(null, { gain: 0.7, time: 4, type: 'sawtooth', from: 46, to: 26, attack: 0.4 })
    for (let i = 0; i < 6; i++) this.tone(null, { gain: 0.1, time: 0.7, type: 'square', from: 130 + Math.random() * 200, to: 70, delay: 0.3 + i * 0.55 })
  }

  // sparse heartbeat of drums while a wave is running, distant metal otherwise
  music(dt, intense) {
    if (!this.ctx) return
    this.beat = (this.beat ?? 0) - dt
    if (this.beat > 0) return
    if (intense) {
      this.step16 = ((this.step16 ?? 0) + 1) % 16
      this.beat = 0.136
      const s = this.step16
      if (s % 4 === 0) this.tone(null, { gain: 0.34, time: 0.16, from: 120, to: 40 })
      if (s % 8 === 4) this.noise(null, { gain: 0.09, time: 0.11, type: 'highpass', from: 1800 })
      if (s % 2 === 0) this.tone(null, { gain: 0.07, time: 0.12, type: 'sawtooth', from: [55, 55, 65, 49][s >> 2] * (s % 4 === 2 ? 2 : 1) })
    } else {
      this.beat = 5 + Math.random() * 11
      const f = clamp(90 + Math.random() * 260, 90, 350)
      this.tone(null, { gain: 0.045, time: 2.6, type: 'triangle', from: f, to: f * 0.96, attack: 0.02 })
      this.noise(null, { gain: 0.03, time: 1.8, type: 'bandpass', from: f * 5, to: f * 3, q: 5 })
    }
  }
}
