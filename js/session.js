// Runs one piece of music in one of three ways. Port of Model/PlaySession.swift.
//   {wait: true}  moves on only after the right note      {tempo: 0.75}  plays in time      {listen: 1}  is played by Bobo
// The world outside (sound, clock, memory) is handed in, so test/course.js can play the whole course in a minute.
import { OPEN, spot, firstPosition, sameSpot } from './music.js'
import { tr } from './store.js'
import { fingerName } from './lines.js'

export class PlaySession {
  constructor({ chart, bpm, meter = 4, pickup = 0, tune = null, mode, hub, store, after, auto = false, resume = null }) {
    Object.assign(this, { chart, beats: chart.playable, bpm, meter, pickup, tune, mode, hub, store, auto })
    this.id = Symbol('session')
    this.index = 0; this.marks = new Map(); this.streak = 0; this.misses = 0; this.hint = null; this.finished = false; this.running = false
    this.cheers = 0; this.lastSpots = []; this.plucked = -100; this.countIn = null; this.demoing = false; this.idle = false
    this.muffled = 0; this.tricky = new Map(); this.tuning = []; this.scroll = -1; this.scrolledAt = null
    this.timers = new Set(); this.open = []
    // Everything a session has planned stops with it.
    this.after = (sec, f) => { const cancel = after(sec, () => { this.timers.delete(cancel); f() }); this.timers.add(cancel); return cancel }
    this.onChange = this.onFinish = null
    // Go on where the last visit stopped.
    if (this.waiting && resume?.length && resume.length < this.beats.length) {
      resume.forEach((m, i) => this.marks.set(this.beats[i].id, m))
      this.index = resume.length; this.scroll = this.beats[this.index].start - 1
    }
  }
  get waiting() { return !!this.mode.wait }
  get listening() { return !!this.mode.listen }
  get current() { return this.beats[this.index] ?? null }
  get secondsPerBeat() { return 60 / (this.bpm * (this.mode.tempo || this.mode.listen || 1)) }
  changed() { this.onChange?.() }

  // Start and stop

  start() {
    if (this.running || !this.beats.length) return
    const { hub, meter } = this, spb = this.secondsPerBeat
    this.running = true
    this.started = hub.now()
    hub.listen(this.id, this.waiting, (heard, at, id) => this.heard(heard, at, id))
    if (this.waiting) this.ask()
    else if (this.listening) {
      this.clockStart = hub.now() + 0.7
      for (const b of this.beats) hub.play(b.cue, this.clockStart + b.start * spb, 0.6)
      this.playTune(0.5)
      this.runClock()
    } else {
      const lead = meter === 6 ? 6 : meter, begin = hub.now() + 0.3, clicks = []
      this.clockStart = begin + lead * spb
      for (let i = 0; i < lead; i++) if (meter !== 6 || i % 3 === 0) { const at = begin + i * spb; hub.click(i === 0, at, 0.35); clicks.push({ at, hz: i === 0 ? 2400 : 1800 }) }
      hub.timeClicks?.(clicks)
      let n = 0
      for (let b = this.pickup % meter; b < this.chart.length; b++, n++) if (meter !== 6 || n % 3 === 0) hub.click(n % meter === 0, this.clockStart + b * spb, this.store.headphones ? 0.3 : 0.1)
      if (this.store.headphones) this.playTune(0.18)           // out loud the app would hear itself
      this.plan()
      if (hub.robot) for (const b of this.beats) this.after(this.clockStart + b.start * spb - hub.now(), () => this.robotPlays(b))
      this.runClock()
    }
    this.changed()
  }
  playTune(gain) { for (const t of this.tune || []) this.hub.playMidi(t.midi, this.clockStart + t.start * this.secondsPerBeat, gain) }

  halt() { for (const c of this.timers) c(); this.timers.clear() }
  stop() {
    if (this.running) this.store.practised(this.hub.now() - this.started)
    this.running = false
    this.halt()
    this.hub.leave(this.id)
  }
  complete() {
    if (this.finished || !this.running) return
    this.store.practised(this.hub.now() - this.started)
    this.running = false
    this.halt()
    this.hub.leave(this.id, false)
    this.after(this.waiting ? 0.9 : 0.5, () => { this.finished = true; this.changed(); this.onFinish?.(this) })
    this.changed()
  }

  // Where the music is

  /** Position in beats for drawing. Call once per frame. */
  position() {
    const now = this.hub.now()
    if (this.waiting) {
      const target = this.current?.start ?? this.chart.length, dt = Math.min(0.1, now - (this.scrolledAt ?? now))
      this.scrolledAt = now
      return this.scroll += (target - this.scroll) * (1 - Math.exp(-dt * 7))
    }
    return this.clockStart === undefined ? -this.meter : (now - this.clockStart) / this.secondsPerBeat
  }

  runClock() { this.tick(); if (this.running) this.after(0.015, () => this.runClock()) }
  tick() {
    const spb = this.secondsPerBeat, t = (this.hub.now() - this.clockStart) / spb
    const count = t < 0 ? Math.ceil(-t) : null
    if (count !== this.countIn) { this.countIn = count; this.changed() }
    const b = this.current
    this.settle()
    if (!b) { if (t > this.chart.length && !this.open.length) this.complete(); return }
    if (this.listening) { if (t >= b.start) { this.sound(b.cue.spots); this.index++; this.changed() } return }
    if (this.hub.delay !== this.plannedFor) this.plan()                    // the clicks of the count-in have just told the real delay
    // The road moves on in time for the next note. The answer may come a little later than that and still counts.
    const slack = this.tolerance(this.index) / spb, next = this.beats[this.index + 1], late = this.hub.delay / spb
    if (t > Math.min(b.start + slack + 0.12 / spb, next ? next.start - 0.08 / spb : Infinity) + late) { this.open.push(b); this.index++; this.passHit(); this.changed() }
  }
  isHit(b) { const m = this.marks.get(b.id); return m === 'hit' || m === 'near' }
  passHit() { while (this.current && this.isHit(this.current)) this.index++ }
  /** Give up on notes whose answer can no longer come. */
  settle(all = false) {
    const now = this.hub.now(), late = b => now > this.clockStart + b.start * this.secondsPerBeat + this.tolerance(this.beats.indexOf(b)) + this.hub.delay + 0.4
    while (this.open.length && (all || late(this.open[0]))) {
      const b = this.open.shift()
      if (!this.isHit(b)) { this.marks.set(b.id, 'missed'); this.streak = 0; this.remember(b, false); this.changed() }
    }
  }
  /** Tell the ear everything that is still to come, and when. */
  plan() {
    this.plannedFor = this.hub.delay
    if (this.store.touchPlay) return
    this.hub.follow(this.beats.flatMap((b, i) => this.isHit(b) ? [] : [{ id: b.id, at: this.clockStart + b.start * this.secondsPerBeat + this.hub.delay, tol: this.tolerance(i) + 0.05, expect: this.expectation(b.cue) }]), this.id)
  }
  /** Children get a wide window, but never so wide that two notes overlap. */
  tolerance(i) {
    const gap = i + 1 < this.beats.length ? (this.beats[i + 1].start - this.beats[i].start) * this.secondsPerBeat : 1
    return Math.min(0.28, gap * 0.46)
  }

  // Asking and judging

  expectation(cue) { return this.store.touchPlay ? null : cue.spot ? { note: cue.spot.midi } : cue.chord ? { chord: cue.chord } : null }

  ask() {
    const b = this.current
    if (!b) return this.complete()
    this.misses = 0; this.muffled = 0; this.idle = false
    this.lastBeatAt = this.hub.now()
    this.hub.expect(this.expectation(b.cue), this.id)
    this.robot(this.auto ? 0.12 : 0.45 + Math.random() * 0.3)
    this.watchIdle(this.index)
  }
  watchIdle(i) {
    this.idleTimer?.()
    this.idleTimer = this.after(9, () => { if (this.running && this.index === i && !this.demoing && !this.paused) { this.idle = true; this.changed() } })
  }

  heard(h, at, id) {
    if (!this.running || this.demoing || this.paused || this.listening) return
    if (this.waiting) {
      const b = this.current
      if (!b) return
      if (h.kind === 'right') { if (b.cue.spot?.fret === 0 && h.cents) this.tuning.push(h.cents); this.right(b) }
      else if (h.kind === 'wrong') this.wrong(b, h.midi)
      else if (h.kind === 'missing') this.missing(b, h.spot)
      else this.unclear(b)
      return this.changed()
    }
    const i = this.beats.findIndex(b => b.id === id), b = this.beats[i]
    if (h.kind !== 'right' || !b || this.isHit(b)) return
    const off = at - this.hub.delay - this.clockStart - b.start * this.secondsPerBeat
    if (Math.abs(off) > this.tolerance(i) + 0.05) return
    this.marks.set(b.id, Math.abs(off) < 0.12 ? 'hit' : 'near')
    this.streak++; this.cheers++
    this.sound(b.cue.spots)
    this.remember(b, true)
    this.passHit()
    this.changed()
  }
  right(b) {
    const first = this.misses === 0
    this.marks.set(b.id, first ? 'first' : 'retry')
    this.remember(b, first)
    this.streak = first ? this.streak + 1 : 0
    this.cheers++
    this.hint = null
    this.sound(b.cue.spots)
    this.index++
    this.ask()
  }
  remember(b, first) {
    const s = b.cue.spot
    if (!s) return
    this.store.played(s.midi, first)
    if (!first) this.tricky.set(s.midi, { spot: s, n: (this.tricky.get(s.midi)?.n || 0) + 1 })
  }
  wrong(b, midi) {
    // The last string ringing on, or a brush against a neighbour right after a good note, is not a mistake.
    if (this.hub.now() - this.lastBeatAt <= 0.3) return
    this.misses++
    const want = b.cue.spot
    if (!want) return
    // Where on the neck that sound most likely came from.
    const same = midi - OPEN[want.string], got = same >= 0 && same <= 4 ? spot(want.string, same) : firstPosition(midi)
    if (got) this.sound([got])
    this.show(advice(want, got), got)
    this.helpIfStuck()
  }
  missing(b, s) {
    this.misses++
    this.show(tr(`就差一点！${fingerName(s.finger)}再按紧一些。`, `So close! Press ${fingerName(s.finger)} a bit firmer.`))
    this.helpIfStuck()
  }
  unclear(b) {
    if (this.hub.now() - this.lastBeatAt <= 0.4 || ++this.muffled < 2) return
    this.muffled = 0
    this.show(b.cue.spot?.fret > 0 ? tr('声音有点闷。指尖竖起来，贴近品丝按紧。', 'A bit muffled. Stand your fingertip up, close to the fret.') : tr('我没听清，再弹一次好吗？', "I didn't catch that. One more time?"))
  }
  helpIfStuck() { if (this.misses === 3) this.demo() }
  show(text, spot = null) {
    const h = this.hint = { text, spot }
    this.after(3.2, () => { if (this.hint === h) { this.hint = null; this.changed() } })
  }
  sound(spots) { this.lastSpots = spots; this.plucked = this.hub.now() }

  // Help

  /** Bobo plays the current note. The app does not listen to itself meanwhile. */
  demo() {
    const b = this.current
    if (!this.waiting || !this.running || this.demoing || this.paused || !b) return
    this.demoing = true; this.idle = false
    this.hub.expect(null, this.id)
    this.changed()
    this.after(0.45, () => { this.hub.play(b.cue); this.sound(b.cue.spots); this.changed() })
    this.after(1.75, () => this.hub.silence())
    this.after(1.95 + this.hub.delay, () => {
      this.demoing = false
      this.hub.forget()
      this.hub.expect(this.expectation(b.cue), this.id)
      this.robot(0.6)
      this.watchIdle(this.index)
      this.changed()
    })
  }
  /** Somebody has knocked: nothing is asked while they choose what to do. */
  pause() {
    if (!this.waiting || !this.running || this.demoing || this.paused || !this.current) return false
    this.paused = true; this.idle = false; this.hint = null
    this.hub.expect(null, this.id)
    this.changed()
    return true
  }
  goOn() {
    if (!this.paused) return
    this.paused = false
    if (!this.running) return
    this.hub.forget()
    this.hub.expect(this.expectation(this.current.cue), this.id)
    this.robot(0.6)
    this.watchIdle(this.index)
    this.changed()
  }
  skip() {
    const b = this.current
    if (!this.waiting || !this.running || !b || this.demoing) return
    this.marks.set(b.id, 'skipped')
    this.streak = 0; this.hint = null
    this.index++
    this.ask()
    this.changed()
  }
  /** Playing by touching the neck on screen, for trying the app without a guitar. */
  touch(s) {
    if (!this.running || !this.store.touchPlay || this.demoing || this.paused || this.listening) return
    const at = this.hub.now() + this.hub.delay, t = (this.hub.now() - this.clockStart) / this.secondsPerBeat, fits = b => !b.cue.spot || b.cue.spot.midi === s.midi
    // In time, the nearest note of that pitch is meant, even if the road has just moved on.
    const b = this.waiting ? this.current : this.beats.filter(b => fits(b) && !this.isHit(b)).sort((a, b) => Math.abs(a.start - t) - Math.abs(b.start - t))[0]
    this.hub.play(b && !b.cue.spot ? b.cue : { spot: s, spots: [s] })
    if (b) this.heard(fits(b) ? { kind: 'right', cents: 0 } : { kind: 'wrong', midi: s.midi }, at, b.id)
  }

  // Result

  get firstTry() { return [...this.marks.values()].filter(m => m === 'first' || m === 'hit' || m === 'near').length }
  get stars() {
    const share = this.beats.length ? this.firstTry / this.beats.length : 1
    return this.waiting ? (share >= 0.88 ? 3 : share >= 0.65 ? 2 : 1) : share >= 0.82 ? 3 : share >= 0.55 ? 2 : 1
  }
  get trickiest() { return [...this.tricky.values()].filter(t => t.n >= 2).sort((a, b) => b.n - a.n)[0]?.spot ?? null }
  /** The two bars where most went wrong: {from, to} in beats, or null when nothing stands out or the piece is that short anyway. */
  get hardest() {
    const { meter, pickup } = this, first = pickup % meter, bars = [], end = this.chart.length
    if (end < meter * 3.5) return null
    for (const b of this.beats) if (['retry', 'skipped', 'missed'].includes(this.marks.get(b.id))) { const i = b.start < first ? 0 : Math.floor((b.start - first) / meter + 0.001); bars[i] = (bars[i] || 0) + 1 }
    let best = 0, at = 0
    for (let i = 0; i < Math.ceil((end - first) / meter); i++) { const n = (bars[i] || 0) + (bars[i + 1] || 0); if (n > best) { best = n; at = i } }
    // A bar at the very end is practised together with the one before it.
    while (at > 0 && first + (at + 2) * meter > end + 0.01) at--
    return best >= 2 ? { from: first + at * meter, to: Math.min(end, first + (at + 2) * meter), slips: best } : null
  }
  /** How far the piece has come, 0...1 */
  get progress() { return this.finished ? 1 : this.beats.length ? this.index / this.beats.length : 0 }
  get outOfTune() { return this.tuning.length >= 4 && Math.abs(this.tuning.reduce((a, b) => a + b, 0) / this.tuning.length) > 28 }

  // Robot

  robotPlays(b, slip) {
    const r = this.hub.robot, s = b.cue.spot
    if (s) r.pluck(slip ? s.midi + (s.fret === 0 ? 1 : -1) : s.midi, s.string); else r.strum(b.cue.spots.map(x => x.midi))
  }
  robot(sec) {
    const r = this.hub.robot, b = this.current
    if (!r || !b) return
    this.robotTimer?.()
    const slip = this.waiting && this.misses === 0 && Math.random() < r.slips
    this.robotTimer = this.after(sec, () => {
      this.robotPlays(b, slip)
      if (this.waiting) this.robotTimer = this.after(1.6, () => { if (this.current === b && !this.demoing) this.robot(0) })
    })
  }
}

export function advice(want, got) {
  if (!got) return tr('再试一次！', 'Try again!')
  if (got.string === want.string) {
    if (want.fret === 0) return tr('手指松开，弹空弦。', 'Lift your finger and play the open string.')
    if (got.fret === 0) return tr(`还没按到哦，用${fingerName(want.finger)}按住第 ${want.fret} 品。`, `Not pressed yet. Use ${fingerName(want.finger)} on fret ${want.fret}.`)
    const d = Math.abs(got.fret - want.fret), frets = d > 1 ? 'frets' : 'fret'
    return got.fret > want.fret ? tr(`高了一点，往琴头挪 ${d} 品。`, `A little high. Move ${d} ${frets} toward the head.`) : tr(`低了一点，往琴身挪 ${d} 品。`, `A little low. Move ${d} ${frets} toward the body.`)
  }
  return got.string > want.string ? tr(`那是第 ${got.string} 弦。换细一点的第 ${want.string} 弦。`, `That was string ${got.string}. Try string ${want.string}, a thinner one.`)
    : tr(`那是第 ${got.string} 弦。换粗一点的第 ${want.string} 弦。`, `That was string ${got.string}. Try string ${want.string}, a thicker one.`)
}
export { sameSpot }
