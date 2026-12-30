// Runs one piece of music in one of three ways. Port of Model/PlaySession.swift.
//   {wait: true}  moves on only after the right note      {tempo: 0.75}  plays in time      {listen: 1}  is played by Bobo
//   {tempo: 0.75, halt: true}  rolls on in time, but stops at a note until it is right
//   {tempo: 0.75, band: true}  a band plays along; the music never stops, and every note turns out hit or missed
// The world outside (sound, clock, memory) is handed in, so test/course.js can play the whole course in a minute.
import { OPEN, spot, firstPosition, sameSpot } from './music.js'
import { tr } from './store.js'
import { follow } from './ear.js'
import { fingerName } from './lines.js'
import { arrange } from './band.js'

export class PlaySession {
  constructor({ chart, bpm, meter = 4, pickup = 0, tune = null, mode, hub, store, after, auto = false, resume = null, song = null }) {
    Object.assign(this, { chart, beats: chart.playable, bpm, meter, pickup, tune, mode, hub, store, auto, song })
    this.id = Symbol('session')
    this.index = 0; this.marks = new Map(); this.streak = 0; this.misses = 0; this.hint = null; this.finished = false; this.running = false
    this.cheers = 0; this.lastSpots = []; this.plucked = -100; this.countIn = null; this.demoing = false; this.idle = false
    this.muffled = 0; this.tricky = new Map(); this.tuning = []; this.scroll = -1; this.scrolledAt = null
    this.timers = new Set(); this.open = []; this.many = this.beats.some(b => b.cue.pair)          // more than one voice: many strings ring at once
    // Everything a session has planned stops with it.
    this.after = (sec, f) => { const cancel = after(sec, () => { this.timers.delete(cancel); f() }); this.timers.add(cancel); return cancel }
    this.onChange = this.onFinish = null
    // Go on where the last visit stopped.
    if (this.patient && resume?.length && resume.length < this.beats.length) {
      resume.forEach((m, i) => this.marks.set(this.beats[i].id, m))
      this.index = resume.length; this.scroll = this.beats[this.index].start - 1
    }
  }
  get waiting() { return !!this.mode.wait }
  /** Rolls with the beat, and stops where a note is wrong or missing */
  get halting() { return !!this.mode.halt }
  /** Is there a band, and does somebody play with it? */
  get band() { return !!this.mode.band && !!this.song }
  /** Does the music wait for the right note, in one way or the other? */
  get patient() { return this.waiting || this.halting }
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
    hub.listen(this.id, this.patient, (heard, at, id) => this.heard(heard, at, id), this.band && !this.listening)
    if (this.waiting) this.ask()
    else if (this.band) {
      this.score = arrange(this.song, { spb, lead: this.listening ? 0 : this.store.headphones ? 0.9 : 0.5 })
      this.unready = hub.rehearse(this.score, spb, tape => { this.unready = null; if (this.running) { this.tape = tape; this.strikeUp(this.score.begin) } })
    }
    else if (this.listening) {
      this.clockStart = hub.now() + 0.7
      for (const b of this.beats) hub.play(b.cue, this.clockStart + b.start * spb, 0.6)
      this.playTune(0.5)
      this.runClock()
    } else {
      const lead = meter === 6 ? 6 : meter, begin = hub.now() + 0.3, clicks = [], from = this.halting && this.index ? this.current.start : 0
      this.clockStart = begin + (lead - from) * spb
      for (let i = 0; i < lead; i++) if (meter !== 6 || i % 3 === 0) { const at = begin + i * spb; hub.click(i === 0, at, 0.35); clicks.push({ at, hz: i === 0 ? 2400 : 1800 }) }
      hub.timeClicks?.(clicks)
      // Out loud, a click together with a ringing string sounds like that string played once more: the road would run ahead of the
      // player. So where it waits for every note the beat is only seen, unless there are headphones.
      const sounds = []; let n = 0
      if (!this.halting || this.store.headphones) for (let b = this.pickup % meter; b < this.chart.length; b++, n++) if (meter !== 6 || n % 3 === 0) { const strong = n % meter === 0; sounds.push({ beat: b, play: at => hub.click(strong, at, this.store.headphones ? 0.3 : 0.1) }) }
      if (this.store.headphones) for (const t of this.tune || []) sounds.push({ beat: t.start, play: at => hub.playMidi(t.midi, at, 0.18) })           // out loud the app would hear itself
      // Where the music may stop at any note, a sound is only made when it is certain to come.
      if (this.halting) { this.sounds = sounds.filter(x => x.beat > from - 0.01).sort((a, b) => a.beat - b.beat); this.lastBeatAt = hub.now(); this.first = this.index }
      else for (const x of sounds) x.play(this.clockStart + x.beat * spb)
      this.plan()
      if (this.halting) this.robot()
      else if (hub.robot) for (const b of this.beats) this.after(this.clockStart + b.start * spb - hub.now(), () => this.robotPlays(b))
      this.runClock()
    }
    this.changed()
  }
  /** The band begins at beat `from`. */
  strikeUp(from) {
    const { hub, score, secondsPerBeat: spb } = this, begin = hub.now() + 0.25
    this.clockStart = begin - from * spb; this.from = from
    this.hush = hub.strike(this.tape, begin, (from - score.begin) * spb, this.listening ? 0.35 : 0.5)
    if (this.listening) for (const b of this.beats) if (b.start > from - 0.01) hub.play(b.cue, this.clockStart + b.start * spb, 0.6)
    if (!this.listening) { this.plan(); if (hub.robot) for (const b of this.beats) if (b.start > from - 0.01 && !this.isHit(b)) this.after(this.clockStart + b.start * spb - hub.now(), () => this.robotPlays(b, Math.random() < hub.robot.slips)) }
    this.runClock(); this.changed()
  }
  playTune(gain) { for (const t of this.tune || []) this.hub.playMidi(t.midi, this.clockStart + t.start * this.secondsPerBeat, gain) }

  /** With a band: the music rests, and goes on with one bar of run-up before the bar where it was. */
  rest() {
    if (!this.band || !this.running || this.paused || this.clockStart === undefined) return
    this.paused = true; this.restAt = (this.hub.now() - this.clockStart) / this.secondsPerBeat
    this.hush?.(); this.halt(); if (!this.listening) this.hub.expect(null, this.id)          // now the strings turn pages again
    this.changed()
  }
  again() {
    if (!this.paused || !this.running) return
    const { meter, beats } = this, first = this.pickup % meter, bar = first + Math.floor((this.restAt - first) / meter) * meter, i = beats.findIndex(b => b.start >= bar - 0.01)
    this.paused = false; this.open = []; this.index = i < 0 ? beats.length : i; this.first = i < 0 ? 0 : i; this.begun = i < 0
    for (const b of beats.slice(this.index)) this.marks.delete(b.id)
    if (!this.listening) this.hub.forget()
    this.strikeUp(Math.max(this.score.begin, bar - meter))
  }

  halt() { this.unready?.(); this.unready = null; for (const c of this.timers) c(); this.timers.clear() }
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
    if (this.band && this.paused) return this.restAt
    if (this.waiting) {
      const target = this.current?.start ?? this.chart.length, dt = Math.min(0.1, now - (this.scrolledAt ?? now))
      this.scrolledAt = now
      return this.scroll += (target - this.scroll) * (1 - Math.exp(-dt * 7))
    }
    if (this.halting && this.clockStart !== undefined) return this.rolled(now)
    return this.clockStart === undefined ? this.score?.begin ?? -this.meter : (now - this.clockStart) / this.secondsPerBeat
  }
  /** Rolling: the clock itself never stops. A note that is not right yet runs a little over the line, as the answer always comes a
   *  moment late, then comes back and stands there. When the clock is set anew, the road slides over instead of jumping. */
  rolled(now) {
    const t = this.held ?? (now - this.clockStart) / this.secondsPerBeat, b = this.current, free = Math.min(0.24, this.hub.delay + 0.1), dt = Math.min(0.1, now - (this.rolledAt ?? now))
    let to = t
    if (b && t > b.start) { const x = (t - b.start) * this.secondsPerBeat, back = Math.max(0, Math.min(1, (x - free - 0.12) / 0.35)), past = x < free ? x : free + 0.07 * (1 - Math.exp((free - x) / 0.07)); to = b.start + past * (1 - back * back * (3 - 2 * back)) / this.secondsPerBeat }
    const key = `${this.index} ${this.clockStart} ${this.held ?? ''}`
    this.slide = key !== this.slideKey && this.road !== undefined ? this.road - to : (this.slide ?? 0) * Math.exp(-dt * 9)
    this.slideKey = key; this.rolledAt = now
    return this.road = to + this.slide
  }

  runClock() { this.tick(); if (this.running) this.after(0.015, () => this.runClock()) }
  tick() {
    const spb = this.secondsPerBeat, t = (this.hub.now() - this.clockStart) / spb, from = this.first ? this.beats[this.first].start : 0
    if (this.held !== undefined) return
    const left = Math.ceil(from - t), count = t < from && this.index === (this.first ?? 0) && !this.begun && !(this.band && left > (this.meter === 6 ? 6 : this.meter)) ? left : null
    if (t >= from) this.begun = true
    if (count !== this.countIn) { this.countIn = count; this.changed() }
    const b = this.current
    if (this.halting) return this.tickRolling(t, b)
    this.settle()
    if (!b) { if (t > this.chart.length && !this.open.length) this.complete(); return }
    if (this.listening) { if (t >= b.start) { this.sound(b.cue.spots); this.index++; this.changed() } return }
    if (this.hub.delay !== this.plannedFor) this.plan()                    // the clicks of the count-in have just told the real delay
    // The road moves on in time for the next note. The answer may come a little later than that and still counts.
    const slack = this.tolerance(this.index) / spb, next = this.beats[this.index + 1], late = this.hub.delay / spb
    if (t > Math.min(b.start + slack + 0.12 / spb, next ? next.start - 0.08 / spb : Infinity) + late) { this.open.push(b); this.index++; this.passHit(); this.changed() }
  }
  tickRolling(t, b) {
    const { hub, sounds, secondsPerBeat: spb } = this, now = hub.now()
    if (hub.delay !== this.plannedFor) this.plan()
    while (sounds.length && sounds[0].beat <= (b ? b.start : Infinity) + 0.001) {
      const at = this.clockStart + sounds[0].beat * spb
      if (at > now + 0.12) break
      const x = sounds.shift()
      if (at > now - 0.03) x.play(at)
    }
    if (!b) { if (t > this.chart.length) this.complete(); return }
    if (!this.stands && (t - b.start) * spb > this.tolerance(this.index) + hub.delay + 0.2) { this.stands = true; if (this.maybe && !this.misses) this.wrong(b, this.maybe); this.watchIdle(this.index); this.changed() }
  }
  /** Set the clock so that it is beat `t` now. */
  setClock(t) { this.held = undefined; this.clockStart = this.hub.now() - t * this.secondsPerBeat }
  /** The music stands still, wherever it is. */
  hold() { const b = this.current, t = (this.hub.now() - this.clockStart) / this.secondsPerBeat; this.held = b ? Math.min(t, b.start) : t }
  /** And goes on: at the note itself it still waits there, otherwise with at least one beat of run-up. */
  release() {
    const b = this.current, t = this.held
    if (b && t >= b.start) this.setClock(b.start + (this.tolerance(this.index) + this.hub.delay + 0.3) / this.secondsPerBeat)
    else this.setClock(b ? Math.min(t, b.start - 1) : t)
    this.plan()
  }
  isHit(b) { const m = this.marks.get(b.id); return m === 'hit' || m === 'near' }
  passHit() { while (this.current && this.isHit(this.current)) this.index++ }
  /** Give up on notes whose answer can no longer come. */
  settle(all = false) {
    const now = this.hub.now(), late = b => now > this.clockStart + b.start * this.secondsPerBeat + this.tolerance(this.beats.indexOf(b)) + this.hub.delay + (this.band ? 0.28 : 0.4)
    while (this.open.length && (all || late(this.open[0]))) {
      const b = this.open.shift()
      if (!this.isHit(b)) { this.marks.set(b.id, 'missed'); this.streak = 0; this.remember(b, false); this.changed() }
    }
  }
  /** Tell the ear everything that is still to come, and when. */
  plan() {
    this.plannedFor = this.hub.delay
    if (this.store.touchPlay) return
    if (this.halting) return this.hub.follow(this.beats.slice(this.index).map((b, k) => ({ id: b.id, at: this.clockStart + b.start * this.secondsPerBeat + this.hub.delay, tol: this.tolerance(this.index + k), early: this.early(this.index + k), expect: this.expectation(b.cue) })), this.id, true)
    this.hub.follow(this.beats.flatMap((b, i) => this.isHit(b) ? [] : [{ id: b.id, at: this.clockStart + b.start * this.secondsPerBeat + this.hub.delay, tol: this.tolerance(i) + 0.05, expect: this.expectation(b.cue) }]), this.id)
  }
  /** Children get a wide window, but never so wide that two notes overlap. */
  tolerance(i) {
    const gap = i + 1 < this.beats.length ? (this.beats[i + 1].start - this.beats[i].start) * this.secondsPerBeat : 1
    return Math.min(0.28, gap * 0.46)
  }
  /** So much too early, in seconds, is still meant for this note: the music then hurries along. */
  early(i) {
    const before = i > (this.first ?? 0) ? this.beats[i - 1].start : null
    return before === null ? this.secondsPerBeat * 0.5 : Math.max(this.tolerance(i), (this.beats[i].start - before) * this.secondsPerBeat * 0.6)
  }

  // Asking and judging

  expectation(cue) { return this.store.touchPlay ? null : cue.spot ? { note: cue.spot.midi, many: this.many } : cue.chord ? { chord: cue.chord, many: this.many } : null }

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
    if (this.halting) return this.heardRolling(h, at, id)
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
  heardRolling(h, at, id) {
    const b = this.current, i = this.index
    if (!b || b.id !== id) return
    const off = at - this.hub.delay - this.clockStart - b.start * this.secondsPerBeat, tol = this.tolerance(i)
    if (h.kind === 'right') {
      if (b.cue.spot?.fret === 0 && h.cents) this.tuning.push(h.cents)
      // Late or early by much: from here on the music goes with the player.
      this.clockStart += follow(off, tol)
      this.right(b, off > tol ? 'late' : Math.abs(off) < 0.12 ? 'hit' : 'near')
    } else if (off < -0.35) return          // trying something out before the note has come
    else if (h.kind === 'wrong') this.wrong(b, h.midi)
    else if (h.kind === 'missing') this.missing(b, h.spot)
    else if (!this.stands) this.maybe = h.midi          // if the music has to stop, this is why
    else if (h.midi) this.wrong(b, h.midi)
    else this.unclear(b)
    this.changed()
  }
  right(b, mark = 'first') {
    const first = this.misses === 0
    this.marks.set(b.id, first ? mark : 'retry')
    this.remember(b, first)
    this.streak = first ? this.streak + 1 : 0
    this.cheers++
    this.hint = null
    this.sound(b.cue.spots)
    this.index++
    this.next()
  }
  /** On to the next note: ask for it, or, rolling, let it come. */
  next() {
    this.stands = false; this.maybe = 0
    if (!this.halting) return this.ask()
    this.misses = 0; this.muffled = 0; this.idle = false; this.idleTimer?.()
    this.lastBeatAt = this.hub.now()
    this.robot()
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
    if (!want) { if (b.cue.pair) { this.muffled = 1; this.unclear(b); this.helpIfStuck() } return }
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
    if (b.cue.pair) return this.show(tr(`第 ${b.cue.spots[0].string} 弦和第 ${b.cue.spots[1].string} 弦要同一下拨响！`, `Strings ${b.cue.spots[0].string} and ${b.cue.spots[1].string}, both at the same moment!`))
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
    if (!this.patient || !this.running || this.demoing || this.paused || !b) return
    this.demoing = true; this.idle = false
    if (this.halting) this.hold()
    this.hub.expect(null, this.id)
    this.changed()
    this.after(0.45, () => { this.hub.play(b.cue); this.sound(b.cue.spots); this.changed() })
    this.after(1.75, () => this.hub.silence())
    this.after(1.95 + this.hub.delay, () => {
      this.demoing = false
      this.hub.forget()
      if (this.halting) this.release(); else this.hub.expect(this.expectation(b.cue), this.id)
      this.robot(0.6)
      this.watchIdle(this.index)
      this.changed()
    })
  }
  /** Somebody has knocked: nothing is asked while they choose what to do. */
  pause() {
    if (!this.patient || !this.running || this.demoing || this.paused || !this.current) return false
    this.paused = true; this.idle = false; this.hint = null
    if (this.halting) this.hold()
    this.hub.expect(null, this.id)
    this.changed()
    return true
  }
  goOn() {
    if (!this.paused) return
    this.paused = false
    if (!this.running) return
    this.hub.forget()
    if (this.halting) this.release(); else this.hub.expect(this.expectation(this.current.cue), this.id)
    this.robot(0.6)
    this.watchIdle(this.index)
    this.changed()
  }
  skip() {
    const b = this.current
    if (!this.patient || !this.running || !b || this.demoing) return
    this.marks.set(b.id, 'skipped')
    this.streak = 0; this.hint = null
    this.index++
    if (this.halting) { this.setClock(this.current ? Math.max(b.start, this.current.start - 1) : this.chart.length); this.plan() }
    this.next()
    this.changed()
  }
  /** Playing by touching the neck on screen, for trying the app without a guitar. */
  touch(s) {
    if (!this.running || !this.store.touchPlay || this.demoing || this.paused || this.listening) return
    const at = this.hub.now() + this.hub.delay, t = (this.hub.now() - this.clockStart) / this.secondsPerBeat, fits = b => b.cue.pair ? b.cue.spots.some(x => x.midi === s.midi) : !b.cue.spot || b.cue.spot.midi === s.midi
    // In time, the nearest note of that pitch is meant, even if the road has just moved on.
    const b = this.patient ? this.current : this.beats.filter(b => fits(b) && !this.isHit(b)).sort((a, b) => Math.abs(a.start - t) - Math.abs(b.start - t))[0]
    this.hub.play(b && !b.cue.spot && fits(b) ? b.cue : { spot: s, spots: [s] })
    if (this.halting && b && t < b.start - this.early(this.index) / this.secondsPerBeat) return          // much too early, as the ear would find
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
    for (const b of this.beats) if (['retry', 'late', 'skipped', 'missed'].includes(this.marks.get(b.id))) { const i = b.start < first ? 0 : Math.floor((b.start - first) / meter + 0.001); bars[i] = (bars[i] || 0) + 1 }
    let best = 0, at = 0
    for (let i = 0; i < Math.ceil((end - first) / meter); i++) { const n = (bars[i] || 0) + (bars[i + 1] || 0); if (n > best) { best = n; at = i } }
    // A bar at the very end is practised together with the one before it.
    while (at > 0 && first + (at + 2) * meter > end + 0.01) at--
    return best >= 2 ? { from: first + at * meter, to: Math.min(end, first + (at + 2) * meter), slips: best } : null
  }
  /** How far the piece has come, 0...1 */
  get progress() { return this.finished ? 1 : this.beats.length ? this.index / this.beats.length : 0 }
  /** How many notes in a row have just been missed */
  get astray() { let n = 0; for (let i = this.index - 1; i >= 0; i--) { const m = this.marks.get(this.beats[i].id); if (m === 'missed') n++; else if (m) break } return n }
  get outOfTune() { return this.tuning.length >= 4 && Math.abs(this.tuning.reduce((a, b) => a + b, 0) / this.tuning.length) > 28 }

  // Robot

  robotPlays(b, slip) {
    const r = this.hub.robot, s = b.cue.spot
    if (b.cue.pair) for (const x of b.cue.spots) r.pluck(slip && x === b.cue.spots[1] ? x.midi + 1 : x.midi, x.string)
    else if (s) r.pluck(slip ? s.midi + (s.fret === 0 ? 1 : -1) : s.midi, s.string); else r.strum(b.cue.spots.map(x => x.midi))
  }
  robot(sec = 0) {
    const r = this.hub.robot, b = this.current
    if (!r || !b) return
    this.robotTimer?.()
    const slip = this.patient && this.misses === 0 && Math.random() < r.slips
    if (this.halting) sec = Math.max(sec, 0, this.clockStart + b.start * this.secondsPerBeat - this.hub.now())
    this.robotTimer = this.after(sec, () => {
      this.robotPlays(b, slip)
      if (this.patient) this.robotTimer = this.after(1.6, () => { if (this.current === b && !this.demoing) this.robot(0) })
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
