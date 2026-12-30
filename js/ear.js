// Listens to a guitar. Single notes are judged exactly as in BoboGuitar/Core/GuitarEar.swift (test/compare.sh checks that);
// chords are judged in a newer way, which also works in a noisy room or far from the microphone (test/chords.sh).
//
// Every pluck is found by its attack, then judged two ways: a period detector (YIN) that is fast and exact for a single
// string, and a harmonic decomposition that still works while older strings ring on. It is deliberately quick to say
// "right" and slow to say "wrong": a child should never be told off by mistake.
//
// Expect: null | {note: midi} | {chord: {spots: [{string, fret, finger, midi}]}} | {anything: true}
// Heard:  {kind: 'right', cents} | {kind: 'wrong', midi} | {kind: 'missing', spot} | {kind: 'unclear'}

import { Canceller, BLOCK } from './cancel.js'

export const OPEN = [0, 64, 59, 55, 50, 45, 40]          // index = string number; string 1 is the thinnest
export const hzOf = m => 440 * 2 ** ((m - 69) / 12)
export const midiOf = hz => 69 + 12 * Math.log2(hz / 440)

const LOW = 40, HIGH = 76, NOTES = HIGH - LOW + 1
const SHORT = 2400, LONG = 4096
const HOP = 256, SIZE = 1 << 15, FLUX_N = 1024

export class Biquad {
  constructor(b0, b1, b2, a1, a2) { Object.assign(this, { b0, b1, b2, a1, a2, x1: 0, x2: 0, y1: 0, y2: 0 }) }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y
    return y
  }
  static bandpass(f, q, sr) {
    const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al
    return new Biquad(al / a0, 0, -al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0)
  }
  static lowpass(f, q, sr) {
    const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, c = Math.cos(w)
    return new Biquad((1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, -2 * c / a0, (1 - al) / a0)
  }
}

const maxOf = a => { let m = -Infinity; for (const v of a) if (v > m) m = v; return m }
const minOf = a => { let m = Infinity; for (const v of a) if (v < m) m = v; return m }
const sum = a => { let s = 0; for (const v of a) s += v; return s }

/** Rolling along: how far the clock moves after a right note that came `off` seconds late or early. Far off, the music goes on
 *  from there; otherwise it only leans a little toward the player. The page and the ear must agree on this. */
export const follow = (off, tol) => Math.abs(off) > tol ? off : off * 0.15

export class GuitarEar {
  constructor(inputRate) {
    this.factor = Math.max(1, Math.floor(inputRate / 23000))       // input is reduced to about 24 kHz
    const sr = this.sampleRate = inputRate / this.factor
    this.antialias = [Biquad.lowpass(sr * 0.4, 0.54, inputRate), Biquad.lowpass(sr * 0.4, 1.3, inputRate)]
    this.ring = new Float32Array(SIZE)
    // The same sound without its treble: hiss sits high, the strings' own pitch low.
    this.dull = new Float32Array(SIZE); this.dulling = [Biquad.lowpass(1100, 0.54, sr), Biquad.lowpass(1100, 1.3, sr)]
    this.ambient = 0
    this.fft = new RealFFT(FLUX_N)
    this.decomposer = new Decomposer(sr)
    this.onEvent = this.onPitch = this.onLevel = this.onStep = null
    this.attack = -1                          // when the newest attack was, whether or not anybody asked for a note
    this.expect = null
    // While the game waits for a note, talking must not count as playing. Playing in time cannot be cheated that way,
    // and there the click from the speaker would confuse the check, so it is switched off.
    this.strict = true
    this.expectSince = 0; this.skip = 0; this.total = 0; this.pending = 0
    // Every bin below 450 Hz, then twelve bands per octave: low notes and pick noise weigh the same.
    this.bands = []
    const bin = sr / FLUX_N
    for (let f = 70; f < 7000;) {
      const next = Math.max(f + bin, f * 1.0595), a = Math.floor(f / bin)
      this.bands.push([a, Math.max(a + 1, Math.floor(next / bin))])
      f = next
    }
    this.history = []; this.fluxes = []; this.levels = []
    this.peak = 0.02; this.floorLevel = 0.002; this.lastOnset = -100000
    this.onset = null; this.readings = []; this.before = null
    this.sharpAttack = true; this.strongAttack = true
    // How string-like the current sound is. A plucked string is loudest at once, then only fades, at one steady pitch;
    // a voice swells, wobbles and changes colour.
    this.shape = { spread: 9, swell: 9, stir: 9, attack: 0 }
    this.attackFlux = 0; this.early = 0; this.late = 0; this.stirs = []
    this.steady = []; this.ticks = 0; this.ringing = new Map(); this.strummed = -1e9
    this.guess = 0; this.goesOn = false; this.lack = undefined; this.lacks = 0                    // the chord string that rings open, and for how many looks in a row
    this.plan = null; this.roll = false; this.base = 0; this.due = []; this.target = null
    this.band = null                          // {canceller, mic, own, filters, n} while the page plays music itself
  }

  get now() { return this.total / this.sampleRate }

  /**
   * Playing in time: the whole piece at once, as [{id, at, tol, expect}] on the clock that `base` relates to. Every pluck is
   * compared with the notes due around it, so the ear never looks away while it changes from one note to the next.
   * (The app asks for one note after another, and can lose the second of two quick ones.)
   */
  follow(plan, roll = false) { this.setExpect(null); this.plan = plan; this.due = []; this.target = null; this.roll = !!plan && roll }
  /** `roll`: the music stops at a note until it is right. So there is always one note due, the next one, from `early` seconds
   *  before its time and for as long as it takes, and once it is right the one after it is due at once: no quick note is lost. */
  dueAt(t) { if (this.roll) { const b = this.plan.find(b => !b.heard); return b && t >= b.at - b.early ? [b] : [] } return this.plan.filter(b => !b.heard && Math.abs(t - b.at) <= b.tol).sort((a, b) => Math.abs(t - a.at) - Math.abs(t - b.at)) }
  aimAt(b) { this.target = b ?? null; this.expect = b?.expect ?? null }

  setExpect(e) { this.expect = e; this.expectSince = this.total; this.onset = null; this.readings = []; this.steady = [] }

  /** Forget everything heard so far, for example after the app itself has played a sound. */
  flush() {
    this.onset = null; this.readings = []; this.steady = []; this.history = []; this.fluxes = []; this.levels = []
    this.lastOnset = this.total; this.expectSince = this.total
  }

  /** Music comes out of the loudspeaker while somebody plays: from now on `process` is also given what the page itself plays. The
   *  room stays the same from one song to the next, so what was learned about it is kept. */
  withBand(on) {
    if (!on) { this.band = null; return }
    const sr = this.sampleRate, input = sr * this.factor
    this.band = { canceller: this.canceller ??= new Canceller(sr), mic: new Float32Array(BLOCK), own: new Float32Array(BLOCK), taken: new Float32Array(SIZE), filters: [Biquad.lowpass(sr * 0.4, 0.54, input), Biquad.lowpass(sr * 0.4, 1.3, input)], n: 0 }
  }
  processWithBand(samples, played) {
    const { band, ring } = this, [f0, f1] = this.antialias, [g0, g1] = band.filters
    for (let i = 0; i < samples.length; i++) {
      let x = samples[i], y = played[i]
      if (this.factor > 1) {
        x = f1.run(f0.run(x)); y = g1.run(g0.run(y))
        if (++this.skip < this.factor) continue
        this.skip = 0
      }
      band.mic[band.n] = x; band.own[band.n] = y
      if (++band.n < BLOCK) continue
      band.n = 0
      const left = band.canceller.run(band.mic, band.own)
      for (let k = 0; k < BLOCK; k++) {
        const v = ring[this.total & (SIZE - 1)] = left[k]; band.taken[this.total & (SIZE - 1)] = band.canceller.lost ? v : band.mic[k] - v
        this.dull[this.total & (SIZE - 1)] = this.dulling[1].run(this.dulling[0].run(v))
        this.total++
      }
      this.step()          // one block is one step
    }
  }

  process(samples, played = null) {
    if (this.band) return this.processWithBand(samples, played ?? new Float32Array(samples.length))
    const [f0, f1] = this.antialias, ring = this.ring
    for (let i = 0; i < samples.length; i++) {
      let x = samples[i]
      if (this.factor > 1) {
        x = f1.run(f0.run(x))
        if (++this.skip < this.factor) continue
        this.skip = 0
      }
      ring[this.total & (SIZE - 1)] = x
      this.dull[this.total & (SIZE - 1)] = this.dulling[1].run(this.dulling[0].run(x))
      this.total++
      if (++this.pending === HOP) { this.pending = 0; this.step() }
    }
  }

  recent(n, end, ring = this.ring) {
    const out = new Float32Array(n), from = end - n
    for (let i = 0; i < n; i++) { const p = from + i; if (p >= 0 && p > this.total - SIZE) out[i] = ring[p & (SIZE - 1)] }
    return out
  }

  // One step, about every 11 ms

  step() {
    const block = this.recent(HOP, this.total)
    let e = 0
    for (let i = 0; i < HOP; i++) e += block[i] * block[i]
    const rms = Math.sqrt(e / HOP)
    this.peak = Math.max(rms, this.peak * 0.9985, 0.004)
    this.floorLevel = rms < this.floorLevel ? this.floorLevel * 0.9 + rms * 0.1 : Math.min(this.floorLevel * 1.002, 0.02)
    this.levels.push(rms); if (this.levels.length > 40) this.levels.shift()
    this.onLevel?.(Math.min(1, rms / this.peak))

    this.detectAttack(rms)
    const audible = rms > Math.max(0.0012, this.floorLevel * 2.2)
    const pitch = audible ? yin(this.recent(1024 + 340, this.total), this.sampleRate, 1024) : null
    this.onPitch?.(pitch ? pitch.midi : 0, pitch ? pitch.clarity : 0)
    this.onStep?.(rms, pitch)

    if (this.plan && this.onset === null) {
      const next = this.dueAt(this.base + this.now)[0] ?? null
      if (next !== this.target) { this.aimAt(next); this.expectSince = this.total; this.steady = [] }
    }
    if (!this.expect) return
    if (this.onset !== null) this.judge(pitch); else this.legato(pitch)
  }

  detectAttack(rms) {
    const mags = this.fft.magnitudes(this.recent(FLUX_N, this.total))
    const gain = 60 / (this.peak * FLUX_N * 0.25)
    const hush = 60 * 4 * this.floorLevel / this.peak                // room noise should not look like an attack
    const row = new Float32Array(this.bands.length)
    for (let b = 0; b < row.length; b++) {
      let m = 0
      const to = Math.min(this.bands[b][1], mags.length)
      for (let i = this.bands[b][0]; i < to; i++) if (mags[i] > m) m = mags[i]
      row[b] = Math.log(1 + hush + m * gain)
    }
    this.history.push(row)
    if (this.history.length > 4) this.history.shift()
    if (this.history.length < 4) return

    const old = this.history[1], fresh = this.history[3]
    let flux = 0
    for (let i = 0; i < fresh.length; i++) flux += Math.max(0, fresh[i] - old[i])
    flux /= fresh.length
    const fluxes = this.fluxes
    fluxes.push(flux); if (fluxes.length > 36) fluxes.shift()
    if (fluxes.length < 6) return

    const i = fluxes.length - 2, f = fluxes[i]
    const sorted = fluxes.slice(0, -3).sort((a, b) => a - b), median = sorted[sorted.length >> 1]
    const isPeak = f >= fluxes[i - 1] && f >= fluxes[i + 1]
    if (!isPeak || !(f > median * 1.5 + 0.018) || !(rms > Math.max(0.0018, this.floorLevel * 2))) return

    const at = this.total - HOP * 2 - 128
    // The six strings of a strum land within a tenth of a second, so they count as one attack.
    const quiet = this.expect?.chord ? 0.18 : 0.085
    if (!(at - this.lastOnset > quiet * this.sampleRate) || (!this.plan && at < this.expectSince - HOP * 3)) return
    if (this.roll && f <= median * 2 + 0.045 && this.expect && 'note' in this.expect) {
      // Rolling along, a string that only shivers is no new note: neither while the one before it is still being judged, nor long before its time.
      if (this.onset !== null && at - this.onset < 0.2 * this.sampleRate) return
      if (this.target && this.base + at / this.sampleRate < this.target.at - this.target.tol) return
    }
    this.hurry(at)
    this.lastOnset = this.attack = at; this.guess = 0
    this.goesOn = this.onset !== null                       // more strings of a strum that is still being judged

    // A plucked string jumps in loudness within a few hops; a voice swells.
    const earlier = this.levels.slice(0, -4).slice(-4)
    this.sharpAttack = rms > (earlier.length ? maxOf(earlier) : 0) * 1.2 || f > median * 2 + 0.05
    this.strongAttack = f > median * 2 + 0.045
    this.onset = at
    this.attackFlux = f - median
    // How restless the room is without the string. Only an even hiss counts; talking comes and goes, and must not lower the bar.
    const part = q => sorted[Math.floor(sorted.length * q)]
    this.ambient = part(0.8) < 1.7 * part(0.2) ? Math.max(0, part(0.2) - 0.012) : 0
    this.early = 0; this.late = 0; this.stirs = []; this.lack = undefined; this.lacks = 0
    this.readings = []; this.steady = []
    this.before = this.recent(SHORT, at)
    this.beforeNotes = null
    if (this.plan) { this.due = this.dueAt(this.base + at / this.sampleRate); this.aimAt(this.due[0]); if (!this.due.length) this.onset = null }
    this.moving = this.roll && this.target && this.base + at / this.sampleRate - this.target.at <= this.target.tol + 0.05
  }

  // Judging a pluck

  judge(pitch) {
    const elapsed = (this.total - this.onset) / this.sampleRate
    if (elapsed >= 0.052) {
      // In a noisy room the pitch is often plain only once the hiss is gone.
      if (!(pitch?.clarity > 0.82) && this.ambient > 0) pitch = yin(this.recent(1024 + 340, this.total, this.dull), this.sampleRate, 1024)
      if (pitch?.clarity > 0.82) this.readings.push(pitch.midi)
    }

    const loud = this.levels.length ? this.levels[this.levels.length - 1] : 0
    if (elapsed < 0.055) this.early = Math.max(this.early, loud); else this.late = Math.max(this.late, loud)
    if (elapsed >= 0.075 && this.fluxes.length) this.stirs.push(this.fluxes[this.fluxes.length - 1])
    const r = this.readings.slice(-6)
    this.shape = {
      spread: r.length > 1 ? maxOf(r) - minOf(r) : 9, swell: this.early > 0 ? this.late / this.early : 9,
      stir: this.stirs.length ? Math.max(0, sum(this.stirs) / this.stirs.length - this.ambient) : 0, attack: this.attackFlux,
    }
    // Of two quick notes, the pitch tells better than the clock which one this was.
    const m = this.plan && this.due.length > 1 ? this.agreed(2, 0.5) : null, other = m !== null && this.due.find(b => Math.abs(m - b.expect.note) < 0.52)
    if (other) this.aimAt(other)
    const e = this.expect
    if ('note' in e) this.judgeNote(e.note, elapsed)
    else if (e.chord) this.judgeChord(e.chord, elapsed)
    else this.judgeAnything(elapsed)
  }

  drop() { this.onset = null; this.readings = []; this.steady = [] }

  finish(heard) {
    const o = this.onset
    if (o === null) return
    if (this.band && this.expect && (heard.kind === 'right' || heard.kind === 'unclear')) {
      const share = this.against(this.expect)
      if (heard.kind === 'right' ? share < (this.band.canceller.young ? 0.6 : 0.35) : share < 1) return this.drop()          // that was the band
      heard.kind = 'right'          // not a clean sound, but the note asked for is in it, and louder than the band plays it
    }
    if (heard.kind === 'right' && this.expect && 'note' in this.expect) this.ringing.set(this.expect.note, o)
    if (heard.kind === 'wrong') this.ringing.set(heard.midi, o)
    if (heard.kind === 'right' && this.expect?.chord) { this.strummed = o; this.strummedAs = this.expect.chord.id }
    this.drop()
    if (this.plan && this.target && heard.kind === 'right') {
      this.target.heard = true
      const off = this.base + o / this.sampleRate - this.target.at          // the music went on from here
      if (this.roll) for (const b of this.plan) if (!b.heard) b.at += follow(off, this.target.tol)
    }
    this.onEvent?.({ time: o / this.sampleRate, decided: this.now, heard, id: this.target?.id })
  }

  /** The pitch that the last few readings agree on, if they do. */
  agreed(n, spread) {
    if (this.readings.length < n) return null
    const r = this.readings.slice(-n)
    return maxOf(r) - minOf(r) < spread ? sum(r) / n : null
  }

  judgeNote(target, elapsed) {
    const { strict, shape } = this
    // Limits measured on sampled guitars against recorded speech; see Tools/ear_test.swift, part "shape".
    const stringLike = !strict || (shape.swell < 1.15 && shape.stir < 0.034)
    const m = this.agreed(strict ? 3 : 2, strict ? 0.2 : 0.5)
    if (m !== null && Math.abs(m - target) < 0.52 && stringLike) return this.finish({ kind: 'right', cents: (m - target) * 100 })
    if (elapsed < 0.125) return
    if (this.expect.many && elapsed > 0.15 && this.look([{ midi: target }])?.both) return this.finish({ kind: 'right', cents: 0 })

    // A string holds its pitch, or is too mixed with others to give one at all. A voice glides.
    const holds = shape.spread < 0.2 || shape.spread === 9
    // Older strings may still be ringing, so look at what this pluck added.
    const post = this.decomposer.activations(this.recent(Math.min(LONG, this.total - this.onset - 64), this.total))
    this.beforeNotes ??= this.decomposer.activations(this.before)
    const added = post.map((v, i) => Math.max(0, v - 0.9 * this.beforeNotes[i]))
    const top = maxOf(added), mine = added[target - LOW]
    if (elapsed >= 0.145 && top > 0 && mine > 0.55 * top && (!strict || (stringLike && holds && shape.swell > 0.5 && elapsed < 0.24)))
      return this.finish({ kind: 'right', cents: 0 })

    if (elapsed >= 0.19 && this.sharpAttack && stringLike && top > 0) {
      const p = this.agreed(6, 0.18)
      if (p !== null) {
        // Several ringing strings share a low common period, which fools the period detector into naming a note
        // an octave or more too low. The decomposition has the last word on which note was added.
        const heard = Math.round(p), played = LOW + added.indexOf(top)
        const believable = played === heard || [12, 19, 24, 28, 31].includes(played - heard)
        const octave = Math.abs(played - target) === 12 && mine > 0.2 * top
        const old = !this.strongAttack && this.isRinging(played)
        // A low note that has the wanted one among its overtones: more often a voice mixed in than a finger gone astray.
        const deep = [19, 24, 28, 31].includes(target - played)
        if (believable && !octave && !old && !deep && mine < 0.4 * top) {
          // Rolling along, notes follow each other so closely that the last one is easily taken for the new one: only a guess for now.
          if (this.moving && this.isRinging(played)) this.guess = played
          else return this.finish({ kind: 'wrong', midi: played })
        }
      }
    }
    if (elapsed < 0.30) return
    // Someone talking is not a muffled note: say nothing about it.
    if (strict && (shape.swell > 1.3 || shape.stir > 0.045 || (shape.spread > 0.5 && shape.spread < 9))) this.drop()
    else this.finish({ kind: 'unclear', ...(this.guess && { midi: this.guess }) })
  }

  /** With a band: what was played, next to what the band played at the same pitch at that moment. A little of the band always
   *  stays behind; the guitar is far more than that. */
  against(e) {
    const n = Math.min(LONG, Math.max(1600, this.total - this.onset - 64)), of = e.chord ?? { spots: [{ midi: e.note }] }
    return this.decomposer.loudness(of, this.recent(n, this.total)) / (this.decomposer.loudness(of, this.recent(n, this.total, this.band.taken)) + 1e-9)
  }
  isRinging(midi) { const at = this.ringing.get(midi); return at !== undefined && this.total - at < 3 * this.sampleRate }

  judgeAnything(elapsed) {
    const m = this.agreed(4, 0.2)
    if (m !== null && this.shape.swell < 1.06 && this.shape.stir < 0.026) return this.finish({ kind: 'wrong', midi: Math.round(m) })
    if (elapsed >= 0.32) this.finish({ kind: 'unclear' })
  }

  /** The strings of a chord beat against each other, which looks like another strum. A real one makes the chord louder than it still rang. */
  isEcho(chord) {
    const since = (this.onset - this.strummed) / this.sampleRate
    if (chord.pair && this.strummedAs !== chord.id) return since < 0.12          // two other strings than before: no echo can sound like them
    if (since < 0.35) return true                                       // the last strings of a slow strum
    if (this.goesOn || since > 4) return false
    const loud = end => this.decomposer.loudness(chord, this.recent(SHORT, end))
    return loud(this.total) < 1.25 * Math.min(loud(this.onset), loud(this.onset - SHORT / 2))
  }

  judgeChord(chord, elapsed) {
    if (elapsed < 0.16) return
    if ((!this.plan || this.roll) && this.isEcho(chord)) return this.drop()
    if (chord.pair) return this.judgePair(chord, elapsed)
    if (elapsed > 0.28 && this.ticks++ % 2) return
    const v = this.decomposer.check(chord, this.recent(Math.min(LONG, this.total - this.onset - 64), this.total))
    if (v.slipped?.string !== this.lack) { this.lack = v.slipped?.string; this.lacks = 0 }
    this.lacks++
    const fits = v.score > 0.55 && v.stray < 0.3
    if (fits && v.doubt < 0 && v.unheard === 0) return this.finish({ kind: 'right', cents: 0 })
    if (elapsed < 0.26) return                                          // the last strings of a slow strum may still be on their way
    const clear = v.unheard === 0 && v.stray < 0.01 && v.score > 0.65
    // One string of a big chord may be too soft to hear. Of three strings all must be there, or a voice could pass for them.
    const there = chord.spots.length > 3 ? v.faint <= 1 : v.unheard === 0
    if (fits && v.doubt < (clear ? 0.025 : 0.012) && there) return this.finish({ kind: 'right', cents: 0 })
    // Talking near the guitar is not a badly pressed chord: say nothing about it.
    const talk = this.strict && (this.shape.stir > 0.055 || this.shape.swell > 1.4)
    if (!talk && v.score > 0.45 && v.doubt > 0.03 && v.slipped && this.lacks >= 6) return this.finish({ kind: 'missing', spot: v.slipped })
    if (elapsed < 0.42) return                                          // noise comes and goes, the strings stay
    if (talk) this.drop(); else this.finish({ kind: 'unclear' })
  }

  /** Is what was asked for in the sound? Asked every fourth step; in between there is no answer. */
  look(spots, end = this.total) {
    if (this.looks?.on !== this.onset) this.looks = { on: this.onset, n: 0, yes: 0, open: 0, before: this.decomposer.explain(this.recent(SHORT, this.onset), true).notes }
    if (end === this.total && this.looks.n++ % 4) return null
    return this.decomposer.present(spots, this.recent(Math.min(LONG, end - this.onset - 64), end), this.looks.before)
  }
  /** Tune, bass and broken chords on one guitar: many strings ring at once, and the next one is plucked before the last is judged.
   *  Then what was asked for has to be decided at once, and it is right if it is there. */
  hurry(at) {
    if (!this.expect?.many || this.onset === null || at - this.onset < 0.1 * this.sampleRate) return
    if (this.look(this.expect.chord?.spots ?? [{ midi: this.expect.note }], at).both) this.finish({ kind: 'right', cents: 0 })
  }
  /**
   * Two strings plucked at once, while others may still be ringing. Both are there when the sound cannot be explained without
   * either of them, nor with one of them at another fret. Limits measured on three guitars in five surroundings (test/pairs.sh).
   */
  judgePair(pair, elapsed) {
    const v = this.look(pair.spots)
    if (!v) return
    const L = this.looks
    L.yes = v.both ? L.yes + 1 : 0; L.open = v.slipped ? L.open + 1 : 0
    if (L.yes >= 2 || v.both && (v.plain || elapsed > 0.42 || this.roll)) return this.finish({ kind: 'right', cents: 0 })
    if (elapsed < 0.3) return
    const talk = this.strict && (this.shape.stir > 0.055 || this.shape.swell > 1.4)
    if (!talk && L.open >= 4) return this.finish({ kind: 'missing', spot: v.slipped })
    if (elapsed < 0.46) return
    if (talk) this.drop(); else this.finish({ kind: 'unclear' })
  }

  /** A very soft pluck, or a finger put down on a ringing string, has no attack to find.
      Accept the wanted note once it has clearly appeared. */
  legato(pitch) {
    if (!('note' in this.expect) || !(this.total - this.expectSince > Math.floor(0.15 * this.sampleRate))) { this.steady = []; return }
    const target = this.expect.note, last9 = this.fluxes.slice(-9)
    const calm = this.fluxes.length >= 12 && maxOf(last9) < 0.05 && sum(last9) / 9 < 0.024
    if (pitch && pitch.clarity > 0.9 && Math.abs(pitch.midi - target) < 0.45 && !this.isRinging(target)) {
      this.steady.push(pitch.midi)
      const s = this.steady.slice(-9)
      if (s.length >= 9 && calm && maxOf(s) - minOf(s) < 0.12) {
        this.onset = this.total - 8 * HOP
        return this.finish({ kind: 'right', cents: (pitch.midi - target) * 100 })
      }
    } else this.steady = []

    // Compare what sounds now with a moment ago; only a real new pluck makes the wanted note grow.
    this.ticks++
    const loud = this.levels[this.levels.length - 1]
    if (this.ticks % 6 || !calm || !(loud > Math.max(0.0018, this.floorLevel * 2)) || !(this.total - this.lastOnset > Math.floor(0.12 * this.sampleRate))) return
    const fresh = this.decomposer.activations(this.recent(SHORT, this.total))
    const i = target - LOW, top = maxOf(fresh)
    if (!(top > 0) || !(fresh[i] > 0.6 * top)) return
    const stale = this.decomposer.activations(this.recent(SHORT, this.total - SHORT - HOP * 3))
    if (fresh[i] - stale[i] > 0.3 * fresh[i]) {
      this.onset = this.total - SHORT
      this.lastOnset = this.total - HOP * 4
      this.finish({ kind: 'right', cents: 0 })
    }
  }
}

/** de Cheveigné and Kawahara's YIN on the newest samples. Returns fractional midi and clarity. */
export function yin(x, sampleRate, w) {
  const maxLag = x.length - w
  if (maxLag <= 40) return null
  const minLag = Math.max(2, Math.floor(sampleRate / 1000)), start = x.length - w
  const c = new Float32Array(maxLag).fill(1)
  let e0 = 0
  for (let i = start; i < start + w; i++) e0 += x[i] * x[i]
  let e = e0, total = 0
  for (let lag = 1; lag < maxLag; lag++) {
    const q = start - lag
    e += x[q] * x[q] - x[q + w] * x[q + w]
    let r = 0
    for (let i = 0; i < w; i += 4) r += x[start + i] * x[q + i] + x[start + i + 1] * x[q + i + 1] + x[start + i + 2] * x[q + i + 2] + x[start + i + 3] * x[q + i + 3]
    const d = Math.max(0, e0 + e - 2 * r)
    total += d
    c[lag] = total > 0 ? d * lag / total : 1
  }
  let best = -1
  for (let lag = minLag; lag < maxLag - 1; lag++) {
    if (c[lag] < 0.13) {
      while (lag + 1 < maxLag - 1 && c[lag + 1] < c[lag]) lag++
      best = lag; break
    }
  }
  if (best < 0) { best = minLag; for (let l = minLag; l < maxLag - 1; l++) if (c[l] < c[best]) best = l }
  if (!(best > 1 && best < maxLag - 1)) return null
  const a = c[best - 1], b = c[best], g = c[best + 1], den = a - 2 * b + g
  const shift = Math.abs(den) > 1e-9 ? 0.5 * (a - g) / den : 0
  return { midi: midiOf(sampleRate / (best + Math.max(-0.5, Math.min(0.5, shift)))), clarity: 1 - b }
}

const hann = n => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n))

export class RealFFT {
  constructor(n) {
    this.n = n
    const h = this.h = n / 2, bits = Math.log2(h)
    this.window = hann(n); this.windows = new Map([[n, this.window]])
    this.rev = new Uint16Array(h)
    for (let i = 0; i < h; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); this.rev[i] = r }
    this.cos = Float64Array.from({ length: h }, (_, i) => Math.cos(2 * Math.PI * i / n))
    this.sin = Float64Array.from({ length: h }, (_, i) => Math.sin(2 * Math.PI * i / n))
    this.re = new Float64Array(h); this.im = new Float64Array(h)
  }
  /** Magnitudes of x (twice the plain transform, as vDSP has it), zero padded when x is shorter. The window always fits x. */
  magnitudes(x) {
    const { n, h, re, im, rev, cos, sin } = this, m = Math.min(x.length, n)
    let w = this.windows.get(m)
    if (!w) { if (this.windows.size > 40) this.windows.clear(); this.windows.set(m, w = hann(m)) }
    for (let i = 0; i < h; i++) {
      const j = rev[i], a = 2 * i, b = a + 1
      re[j] = a < m ? x[a] * w[a] : 0
      im[j] = b < m ? x[b] * w[b] : 0
    }
    for (let size = 2; size <= h; size *= 2) {
      const half = size / 2, stride = n / size
      for (let k = 0; k < half; k++) {
        const c = cos[k * stride], s = -sin[k * stride]
        for (let i = k; i < h; i += size) {
          const j = i + half, tr = re[j] * c - im[j] * s, ti = re[j] * s + im[j] * c
          re[j] = re[i] - tr; im[j] = im[i] - ti; re[i] += tr; im[i] += ti
        }
      }
    }
    const out = new Float32Array(h)
    out[0] = 2 * Math.abs(re[0] + im[0])
    for (let k = 1; k < h; k++) {
      const j = h - k, ar = re[k] + re[j], ai = im[k] - im[j], br = im[k] + im[j], bi = re[j] - re[k]
      const c = cos[k], s = -sin[k], xr = ar + br * c - bi * s, xi = ai + br * s + bi * c
      out[k] = Math.sqrt(xr * xr + xi * xi)
    }
    return out
  }
}

/** Explains a spectrum as a sum of guitar notes (non-negative least squares over harmonic templates).
    The Swift version multiplies the whole template matrix in every round; here the products of the templates with each
    other are kept, which gives the same answer about ten times faster and matters on an old tablet. */
export class Decomposer {
  constructor(sr) {
    this.sr = sr; this.n = 4096; this.fft = new RealFFT(4096); this.cache = new Map()
    this.lo = Math.floor(70 / sr * this.n); this.hi = Math.floor(3400 / sr * this.n)
  }
  /** Prepare the usual window lengths, so the first note is not judged late. */
  warmUp() { for (let k = 1600; k <= 4000; k += 400) this.templates(k); this.templates(4096) }

  templates(length) {
    const { n, sr, lo } = this, key = Math.max(1600, Math.min(n, Math.floor(length / 400) * 400))
    const hit = this.cache.get(key)
    if (hit) return hit
    const bins = this.hi - lo, atoms = NOTES * 3, width = n / key          // Hann main lobe is ±2·width bins
    const t = new Float32Array(atoms * bins), first = new Int32Array(atoms), last = new Int32Array(atoms)
    for (let a = 0; a < atoms; a++) {
      const f0 = hzOf(LOW + Math.floor(a / 3) + (a % 3 - 1) * 0.3), row = a * bins
      let from0 = bins, to0 = 0
      for (let h = 1; h <= 14; h++) {
        const centre = f0 * h * Math.sqrt(1 + 6e-5 * h * h) / sr * n - lo
        if (centre >= bins + 8) break
        const amp = h ** -0.9, from = Math.max(0, Math.trunc(centre - 2 * width)), to = Math.min(bins - 1, Math.trunc(centre + 2 * width) + 1)
        for (let b = from; b <= to; b++) {
          const u = (b - centre) / width
          if (Math.abs(u) >= 2) continue
          const lobe = Math.abs(u) < 1e-6 ? 1 : Math.abs(Math.sin(Math.PI * u) / (Math.PI * u) / (1 - u * u + 1e-9))
          t[row + b] = Math.max(t[row + b], Math.sqrt(amp * lobe))
          if (b < from0) from0 = b
          if (b >= to0) to0 = b + 1
        }
      }
      let norm = 0
      for (let b = 0; b < bins; b++) norm += t[row + b] ** 2
      const s = 1 / Math.max(1e-6, Math.sqrt(norm))
      for (let b = 0; b < bins; b++) t[row + b] *= s
      first[a] = from0; last[a] = to0
    }
    const gram = new Float32Array(atoms * atoms)
    for (let a = 0; a < atoms; a++) for (let b = a; b < atoms; b++) {
      let g = 0
      for (let i = Math.max(first[a], first[b]), to = Math.min(last[a], last[b]); i < to; i++) g += t[a * bins + i] * t[b * bins + i]
      gram[a * atoms + b] = gram[b * atoms + a] = g
    }
    const made = { key, t, first, last, gram, bins, atoms }
    this.cache.set(key, made)
    return made
  }

  /** The part of the spectrum where the strings are. `clean` takes away the room's hiss, which is what lies between the strings' lines. */
  spectrum(x, clean) {
    const { lo, hi } = this, all = this.fft.magnitudes(x), out = all.slice(lo, hi)
    if (!clean) return out
    const hiss = []                                                     // a low quantile of the neighbourhood, on a coarse grid
    for (let c = lo; c < hi + 16; c += 16) { const near = all.slice(Math.max(4, c - 40), c + 40).sort(); hiss.push(2.5 * near[Math.floor(near.length * 0.3)]) }
    for (let i = 0; i < out.length; i++) { const k = i >> 4, h = hiss[k] + (hiss[k + 1] - hiss[k]) * (i / 16 - k); out[i] = Math.sqrt(Math.max(0, out[i] ** 2 - h * h)) }
    return out
  }
  /** How loud the notes of a chord are in x, whatever else there is. */
  loudness(chord, x) {
    const mags = this.spectrum(x, true), lines = new Set()
    for (const s of chord.spots) for (let h = 1; h <= 8; h++) { const b = Math.round(hzOf(s.midi) * h * Math.sqrt(1 + 6e-5 * h * h) / this.sr * this.n) - this.lo; for (let i = b - 3; i <= b + 3; i++) lines.add(i) }
    let e = 0
    for (const i of lines) e += mags[i] ?? 0
    return e
  }

  /** How strongly each guitar note sounds in x. */
  activations(x) { return x.length < 1600 ? new Float32Array(NOTES) : this.explain(x, false).notes }

  explain(x, clean) {
    const { key, t, first, last, gram, bins, atoms } = this.templates(x.length)
    const mags = this.spectrum(x.subarray(x.length - key), clean), top = new Float32Array(atoms), v = new Float32Array(bins)
    for (let i = 0; i < bins; i++) v[i] = Math.sqrt(mags[i] / key)      // compress, so quiet strings still count
    for (let a = 0; a < atoms; a++) { let s = 0; for (let i = first[a], r = a * bins; i < last[a]; i++) s += t[r + i] * v[i]; top[a] = s }
    let a = Float32Array.from(top), next = new Float32Array(atoms)
    for (let round = 0; round < 45; round++) {
      for (let i = 0; i < atoms; i++) {
        let down = 0
        const r = i * atoms
        for (let j = 0; j < atoms; j++) down += gram[r + j] * a[j]
        next[i] = a[i] * top[i] / (down + 1e-6)
      }
      [a, next] = [next, a]
    }
    return { notes: Float32Array.from({ length: NOTES }, (_, m) => a[m * 3] + a[m * 3 + 1] + a[m * 3 + 2]), v, top, gram, atoms }
  }

  /** How much of the sound stays unexplained, 0 to 1, if only these notes were played. */
  rest({ v, top, gram, atoms }, notes) {
    const id = notes.flatMap(m => [0, 1, 2].map(k => (m - LOW) * 3 + k)), n = id.length, g = new Float64Array(n * n), t = id.map(i => top[i])
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g[i * n + j] = gram[id[i] * atoms + id[j]]
    let a = Float64Array.from(t), next = new Float64Array(n), all = 1e-9
    const down = i => { let s = 0; for (let j = 0; j < n; j++) s += g[i * n + j] * a[j]; return s }
    for (let round = 0; round < 30; round++) { for (let i = 0; i < n; i++) next[i] = a[i] * t[i] / (down(i) + 1e-6); [a, next] = [next, a] }
    for (const x of v) all += x * x
    let left = all
    for (let i = 0; i < n; i++) left += a[i] * (down(i) - 2 * t[i])
    return left / all
  }

  /**
   * Does the strum contain this chord? `score` is the share of the sound that belongs to it. `doubt` is how much better the
   * sound would be explained with one of its strings at another fret; `slipped` is that string if it is a pressed one that
   * rang open. This tells right from wrong on dull and bright guitars alike, in a quiet room as in a noisy one. `stray` is how
   * much another fret outdoes the right one; `unheard` and `faint` count the strings that are (nearly) silent.
   */
  check(chord, window) {
    const heard = this.explain(window, true), a = heard.notes, wanted = new Set(chord.spots.map(s => s.midi)), allowed = new Set(wanted)
    // Upper partials of real strings leak into their octave and fifth; do not count those as foreign notes.
    for (const m of wanted) for (const d of [12, 19, 24, -12]) allowed.add(m + d)
    let inside = 0, all = 1e-6
    a.forEach((v, i) => { all += v; if (allowed.has(i + LOW)) inside += v })
    const top = Math.max(maxOf(a), 1e-6), at = m => a[m - LOW] / top, asked = this.rest(heard, [...wanted])
    let least = Infinity, slipped = null, stray = 0, unheard = 0, faint = 0
    for (const s of chord.spots) {
      const mine = at(s.midi), open = OPEN[s.string]
      if (mine < 0.12) unheard++
      if (mine < 0.08) faint++
      for (let m = open; m < open + 5; m++) if (!wanted.has(m)) {
        // On bright strings an overtone of the chord can outdo the note itself, so it is suspicious only in the place of a silent string.
        if (mine < 0.12 || !allowed.has(m)) stray = Math.max(stray, at(m) - mine)
        if (s.fret > 0 && m !== open) continue                           // a finger slips off, it seldom presses the wrong fret
        const rest = this.rest(heard, chord.spots.map(q => q === s ? m : q.midi))
        if (rest < least) { least = rest; slipped = s.fret > 0 ? s : null }
      }
    }
    return { score: inside / all, doubt: asked - least, slipped, stray, unheard, faint }
  }

  /** The same question for one or two strings, asked for as [{midi, string, fret}]. `before`: what was ringing already, which may go on. */
  present(spots, window, before) {
    const heard = this.explain(window, true), top = Math.max(maxOf(heard.notes), 1e-6), mine = spots.map(s => s.midi), at = m => (heard.notes[m - LOW] ?? 0) / top, old = []
    before.forEach((v, i) => { const m = i + LOW; if (v > 0.12 * top && !mine.includes(m)) old.push(m) })
    const left = (...notes) => this.rest(heard, [...new Set([...old, ...notes])]), all = left(...mine), without = s => mine.filter(m => m !== s.midi)
    // An octave, or an octave and a fifth, melts into the thick string's own overtones: then it is enough that the thick string is right.
    if (spots.length > 1 && [12, 19, 24].includes(mine[1] - mine[0])) { const need = left(mine[1]) / Math.max(all, 1e-6), more = Math.min(...[1, 2, -1, -2].map(d => at(mine[0]) - at(mine[0] + d))); return { both: need > 1.06 && more > 0.1, plain: false, slipped: null } }
    let gain = Infinity, slipped = null
    for (const s of spots) for (const m of s.string ? [0, 1, 2, 3, 4].map(f => OPEN[s.string] + f) : [-2, -1, 1, 2].map(d => s.midi + d)) if (m !== s.midi && m >= LOW) {
      const d = left(m, ...without(s)) - all
      if (d < gain) { gain = d; slipped = d < -0.03 && s.fret > 0 && m === OPEN[s.string] ? s : null }
    }
    const need = Math.min(...spots.map(s => left(...without(s)))) / Math.max(all, 1e-6), soft = Math.min(...mine.map(at))
    return { both: gain > 0.012 && need > 1.03 && soft > 0.1, plain: gain > 0.06 && need > 1.25 && soft > 0.25, slipped }
  }
}
