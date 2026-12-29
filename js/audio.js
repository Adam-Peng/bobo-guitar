// The microphone, the speaker, and one clock for both. Port of Audio/AudioHub.swift.
import { pluck, click } from './synth.js'
import { record } from './band.js'
import { LOWEST, HIGHEST } from './music.js'
import { store } from './store.js'

const perf = () => performance.now() / 1000

class AudioHub {
  constructor() {
    this.mic = 'unknown'                      // unknown | granted | denied
    this.level = 0; this.pitch = 0; this.clarity = 0
    this.notes = new Map(); this.voices = new Set(); this.watchers = new Set()
    this.listener = null; this.onHeard = null; this.seq = 0; this.wanted = null; this.strict = true; this.bias = null
    this.robot = null; this.hearing = false; this.own = []          // [when, which note]: what the page itself has played
    this.dead = false                         // the microphone is open, but delivers nothing at all, not even hiss
  }
  changed() { for (const w of this.watchers) w() }

  // Starting. Browsers allow sound only after a touch, so `start` is called from the first one, and again after every pause.

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return Promise.resolve()
      this.ctx = new AC({ latencyHint: 'interactive' })
      this.ctx.onstatechange = () => { this.bias = null; this.changed() }
      const c = this.ctx, squash = c.createWaveShaper(), down = c.createGain(), curve = new Float32Array(2049)
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 1024 - 1) * 4)      // soft limit, as loud chords add up
      squash.curve = curve; down.gain.value = 0.25
      this.out = c.createGain()
      this.out.connect(down).connect(squash).connect(c.destination)
      this.end = squash          // exactly what goes to the loudspeaker; the ear takes it away from what it hears
      this.warmUp()
    }
    this.session(this.hearing ? 'play-and-record' : 'playback')
    if (this.ctx.state !== 'running') return this.ctx.resume().catch(() => {})
    return Promise.resolve()
  }
  /** Safari only: keep the sound on even with the ring switch off, and the speaker loud while listening.
   *  It has to say 'play-and-record' BEFORE the microphone is opened: after 'playback' Safari refuses it with an InvalidStateError. */
  session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type } catch { /* not supported */ } }

  get running() { return this.ctx?.state === 'running' }
  /** Is there really a microphone at the other end? It can be taken away at any moment. */
  get hears() { return !!(this.robot ? this.tap : this.stream?.active) }

  /** Where the permission stands, without asking for it. */
  async checkMic() {
    if (this.robot) { await this.openMic(); return }
    try {
      const p = await navigator.permissions.query({ name: 'microphone' })
      const look = () => {
        this.permission = p.state
        if (p.state === 'denied') { this.mic = 'denied'; this.why = 'NotAllowedError' }
        else if (this.mic === 'denied') { this.mic = 'unknown'; this.allowed = p.state === 'granted' }          // switched on in the settings meanwhile
        this.changed()
      }
      p.onchange = look
      this.permission = p.state
      if (p.state === 'denied') look()
    } catch { /* Safari and Firefox may not tell */ }
  }

  /** Opens the microphone; the browser may ask first. */
  openMic() {
    if (this.hears) return Promise.resolve(true)
    return this.opening ??= this.open().finally(() => { this.opening = null })
  }
  async open() {
    this.hearing = !this.robot          // from here on, so that a touch while the browser is still asking does not turn it back
    this.start()
    try {
      let source
      if (this.robot) source = this.robot.bus = this.ctx.createGain()
      else {
        if (!navigator.mediaDevices?.getUserMedia) throw Error('no microphone here')
        // The clean-up made for phone calls would eat guitar notes.
        const ask = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } })
        this.stream = await ask().catch(e => { if (e.name !== 'InvalidStateError') throw e; this.session('auto'); return ask() })
        for (const t of this.stream.getTracks()) t.onended = () => { this.stream = null; this.changed() }
        source = this.ctx.createMediaStreamSource(this.stream)
      }
      if (!this.worker) {
        const tap = new URL('./tap.js', import.meta.url)
        try { await this.ctx.audioWorklet.addModule(tap) }
        catch { await this.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([await (await fetch(tap)).text()], { type: 'text/javascript' }))) }      // where only such an address is let through
        this.worker = new Worker(new URL('./ear-worker.js', import.meta.url), { type: 'module' })
        this.worker.onmessage = e => this.fromEar(e.data)
      }
      this.source?.disconnect(); this.tap?.disconnect(); if (this.tap) try { this.end.disconnect(this.tap) } catch { /* was not connected */ }
      const tap = this.tap = new AudioWorkletNode(this.ctx, 'tap', { numberOfInputs: 2, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' })
      this.source = source
      const wire = new MessageChannel()
      this.worker.postMessage({ start: this.ctx.sampleRate, strict: this.strict, port: wire.port2, expect: this.wanted, plan: this.plan, roll: this.roll, seq: this.seq, tune: this.tuning ?? null, talking: !!this.spoken, band: !!this.banded }, [wire.port2])
      tap.port.postMessage({ port: wire.port1 }, [wire.port1])
      source.connect(tap); this.end.connect(tap, 0, 1)
      const mute = this.ctx.createGain(); mute.gain.value = 0          // some browsers only run what leads to the speaker
      tap.connect(mute).connect(this.ctx.destination)
      this.mic = 'granted'; this.dead = false
      // Sound that is not running yet starts with the next touch; it says nothing about the microphone, and Safari may never answer.
      await Promise.race([this.ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, 1000))])
    } catch (e) {
      console.warn('Microphone:', e.name, e.message)
      this.mic = 'denied'; this.why = e.name; this.words = e.message
      this.closeMic()          // half open is not open: the next try has to begin from the beginning
      this.hearing = false; this.session('playback')
    }
    this.changed()
    return this.mic === 'granted'
  }

  closeMic() {
    for (const t of this.stream?.getTracks() ?? []) { t.onended = null; t.stop() }
    this.source?.disconnect(); this.tap?.disconnect(); if (this.tap) try { this.end.disconnect(this.tap) } catch { /* was not connected */ } this.worker?.terminate()
    this.stream = this.source = this.tap = this.worker = null; this.dead = false
  }

  fromEar(m) {
    if ('dead' in m && !this.robot) { this.dead = m.dead; this.changed() }
    if ('level' in m) { this.level = m.level; this.pitch = m.pitch; this.clarity = m.clarity }
    if (m.tuned && m.tuned === this.tuning) this.onTuned?.(m.reading, m.loud)
    if (m.heard && m.seq === this.seq) this.onHeard?.(m.heard, m.at, m.id)       // an answer to an earlier question is out of date
    if (m.signal && !this.isOwn(m.signal)) this.onSignal?.(m.signal)
    if (m.delay) store.delay = Math.round(m.delay * 1000) / 1000
  }

  /** Bobo's own notes come back through the microphone. They must not turn his pages. */
  isOwn(s) {
    const mine = this.own.filter(([t]) => s.at > t - 0.05 && s.at < t + this.delay + 0.3), midi = s.string || s.aim
    return midi ? mine.some(([, m]) => Math.abs(m - midi) < 0.6) : !!s.strum && mine.length > 0
  }

  // The clock: the sound card's own, made smooth enough to draw with.

  now() {
    const p = perf()
    if (!this.running) return p + (this.bias ?? 0)
    const d = this.ctx.currentTime - p
    if (this.bias === null || Math.abs(d - this.bias) > 0.12) this.bias = d
    else if (d > this.bias) this.bias = d
    else this.bias -= 0.00002
    return p + this.bias
  }

  /** How late a note played exactly on the click arrives, because of speaker and microphone delays. */
  get delay() {
    if (this.robot) return 0
    return store.delay ?? (this.ctx?.outputLatency || 0.03) + (this.ctx?.baseLatency || 0.01) + 0.02
  }

  // Listening. When one stage follows another, the new one may appear before the old one goes away. Each listener therefore
  // has an id, and whatever a former listener still says is ignored; otherwise it would leave the new stage deaf.

  /** Start hearing notes. `strict` also rejects voices; playing in time is lenient, as the beat already tells. */
  listen(id, strict, f, band = false) {
    if (this.banded !== band) this.worker?.postMessage({ band })
    this.banded = band; this.listener = id; this.onHeard = f; this.strict = strict; this.wanted = this.plan = null; this.seq++
    this.worker?.postMessage({ strict, flush: true, expect: null, seq: this.seq })
    this.stayAwake(true)
  }
  /** Measure one string exactly; `f` gets {cents, sure} or null, and the loudness, about every 45 ms. */
  tune(midi, f) { this.tuning = midi; this.onTuned = f; this.worker?.postMessage({ tune: midi }) }
  /** Stop hearing notes, and stop the sounds this listener asked for. */
  leave(id, quiet = true) {
    if (this.listener !== id) return
    this.expect(null, id)
    this.listener = this.onHeard = null
    if (quiet) this.silence()
    this.stayAwake(false)
  }
  expect(e, id) {
    if (this.listener !== id) return
    this.wanted = e; this.plan = null; this.seq++
    this.worker?.postMessage({ expect: e, seq: this.seq })
  }
  /** For playing in time: all the notes to come, [{id, at, tol, expect}], with the moments at which the microphone should hear them.
   *  `roll`: one after the other, and the music waits for each. */
  follow(plan, id, roll = false) {
    if (this.listener !== id) return
    this.wanted = null; this.plan = plan; this.roll = roll; this.seq++
    this.worker?.postMessage({ expect: null, plan, roll, seq: this.seq })
  }
  /** Bobo is speaking: strings must be found inside his voice. */
  talking(on) { this.spoken = on; this.worker?.postMessage({ talking: on }) }
  /** Ignore everything heard so far, so the app never grades its own playing. */
  forget() { this.worker?.postMessage({ flush: true }) }
  /** Measure the real delay from clicks that are about to sound. */
  timeClicks(clicks) { if (!this.robot) this.worker?.postMessage({ clicks }) }

  async stayAwake(on) {
    this.awake = on
    try {
      if (on && !this.lock) { this.lock = await navigator.wakeLock?.request('screen'); this.lock?.addEventListener('release', () => { this.lock = null }) }
      // Between two stages the next one takes over at once; let go only when nobody did.
      if (!on) setTimeout(() => { if (!this.awake) { this.lock?.release(); this.lock = null } }, 3000)
    } catch { /* low battery, or not supported */ }
  }

  // Playing

  /** Let the band get ready: `f` is called with its recording once that is made. Answers how to call it off. */
  rehearse(plan, spb, f) {
    let off = false
    const work = record(plan, spb, this.ctx.sampleRate), go = () => {
      if (off) return
      for (const t0 = perf(); perf() - t0 < 0.012;) { const r = work.next(); if (r.done) { const b = this.ctx.createBuffer(1, r.value.length, this.ctx.sampleRate); b.getChannelData(0).set(r.value); return f(b) } }
      setTimeout(go, 0)
    }
    setTimeout(go, 0)
    return () => { off = true }
  }
  /** The band plays, from `skip` seconds into its recording. Answers how to stop it. */
  strike(buffer, at, skip = 0, gain = 0.5) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), v = { s, g }, t = Math.max(this.ctx.currentTime, at)
    s.buffer = buffer; g.gain.value = gain; s.connect(g).connect(this.out)
    if (skip) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.05) }
    s.start(t, skip + t - at)
    this.voices.add(v); s.onended = () => { this.voices.delete(v); g.disconnect() }
    return () => { const n = this.ctx.currentTime; g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + 0.08); try { s.stop(n + 0.1) } catch { /* already over */ } }
  }

  note(midi) {
    let b = this.notes.get(midi)
    if (!b) {
      const x = pluck(midi, this.ctx.sampleRate)
      b = this.ctx.createBuffer(1, x.length, this.ctx.sampleRate); b.getChannelData(0).set(x)
      this.notes.set(midi, b)
    }
    return b
  }
  /** Make the notes one by one while nothing else is going on. */
  warmUp() {
    let m = LOWEST
    const next = () => { while (m <= HIGHEST && this.notes.has(m)) m++; if (m <= HIGHEST) { this.note(m); setTimeout(next, 12) } }
    setTimeout(next, 60)
  }
  add(buffer, at, gain, to = this.out, midi = 0) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), v = { s, g }
    s.buffer = buffer; g.gain.value = gain
    s.connect(g).connect(to)
    s.start(Math.max(this.ctx.currentTime, at))
    if (to === this.out) { if (midi) { this.own = this.own.filter(([t]) => t > this.ctx.currentTime - 2); this.own.push([Math.max(this.ctx.currentTime, at), midi]) } this.voices.add(v); s.onended = () => { this.voices.delete(v); g.disconnect() } }
    return v
  }
  /** `at` is a time on this clock; without it the sound starts now. */
  play(cue, at = this.now(), gain = 0.6) {
    if (!this.ctx) return
    if (cue.spot) this.add(this.note(cue.spot.midi), at, gain, this.out, cue.spot.midi)
    else cue.spots.forEach((s, i) => this.add(this.note(s.midi), at + i * 0.016, gain * 0.5, this.out, s.midi))
  }
  playMidi(midi, at = this.now(), gain = 0.6) { if (this.ctx) this.add(this.note(Math.min(HIGHEST, midi)), at, gain, this.out, midi) }
  click(accent, at, gain = 0.22) {
    if (!this.ctx) return
    this.ticks ??= [false, true].map(a => { const x = click(a, this.ctx.sampleRate), b = this.ctx.createBuffer(1, x.length, this.ctx.sampleRate); b.getChannelData(0).set(x); return b })
    this.add(this.ticks[accent ? 1 : 0], at, gain)
  }
  /** A little rising flourish for finished lessons. */
  cheer() { [60, 64, 67, 72, 76].forEach((m, i) => this.playMidi(m, this.now() + i * 0.09, 0.42)) }

  silence() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    for (const { s, g } of this.voices) {
      g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.06)
      try { s.stop(t + 0.07) } catch { /* already over */ }
    }
  }
}

export const hub = new AudioHub()

/** Plays the guitar for automated runs, through the very same listening code. */
export class RobotGuitar {
  constructor(slips = 0.12) { this.slips = slips; this.ringing = []; this.strings = {} }
  /** A string can only sound one note, so a new one ends the last. */
  pluck(midi, string = 0) {
    const t = hub.ctx.currentTime, old = string && this.strings[string]
    if (old) { old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 0.012) }
    this.strings[string] = hub.add(hub.note(midi), t, 0.35, this.bus)
  }
  strum(midis) {
    const t = hub.ctx.currentTime
    for (const v of this.ringing) { v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + 0.05) }
    this.ringing = midis.map((m, i) => hub.add(hub.note(m), t + i * 0.01, 0.2, this.bus))
  }
}
