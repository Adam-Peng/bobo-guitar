// Hears what is meant for the page and not for the music: one open string left to ring, a strum, or two knocks on the wood.
// It listens along with the ear in ear.js, which finds the attacks. A melody never turns a page: only a string that rings on
// alone does, and any other note in the meantime calls it off.
//
// onSignal: {at, aim: midi}      a string has been heard; the page may show it, but nothing happens yet (0: called off)
//           {at, string: midi}   it rang on alone: do it
//           {at, strum: true}    {at, knock: true}
import { OPEN, RealFFT, hzOf } from './ear.js'

export const LOOK = 0.19, HOLD = 0.62          // seconds after the attack
const ONE = 0.7, PURE = 0.92, MANY = 0.68      // how much of a sound the overtones of one pitch explain
const FROM = 70, TO = 1600                     // the overtones between these pitches tell the strings apart
const PART = 0.27                              // two looks this long lie between the attack and HOLD

/** The open string closest to a pitch; 0 when none is within `most` half tones. */
export const stringAt = (midi, most) => { let s = 1; for (let i = 2; i <= 6; i++) if (Math.abs(midi - OPEN[i]) < Math.abs(midi - OPEN[s])) s = i; return Math.abs(midi - OPEN[s]) <= most ? s : 0 }

export class Signals {
  constructor(ear, onSignal) {
    this.ear = ear; this.onSignal = onSignal; this.ms = ear.sampleRate / 1000
    this.quick = new RealFFT(4096); this.fine = new RealFFT(8192); this.short = new RealFFT(2048)
    this.until = -1; this.looks = []; this.count = 0; this.calm = 0
    this.seen = ear.attack; this.now = null; this.taps = []; this.last = -1e9
    ear.onStep = rms => this.step(rms)
  }
  /** Bobo has begun to speak, or has just finished: his last word may still cover a string for a moment. */
  set talking(on) { this.until = on ? Infinity : Math.min(this.until, this.ear.total + 800 * this.ms) }
  tell(c, x) {
    const { ear } = this
    if (x.string) { if (ear.total < this.calm) return; this.calm = ear.total + 900 * this.ms }          // both ways of listening found the same one
    else if (x.aim && ear.total < this.until) return
    this.onSignal({ at: c.at / ear.sampleRate, ...x })
  }

  step(rms) {
    const { ear, ms } = this
    if (ear.total < this.until && !ear.expect && !ear.plan) { if (++this.count % 9 === 0) this.amid() } else if (this.looks.length) this.looks = []
    if (ear.attack !== this.seen) { this.seen = ear.attack; this.begin(ear.attack, rms) }
    const c = this.now, t = c && (ear.total - c.at) / ms / 1000
    if (c && !c.kind && t >= LOOK) this.look(c, ear.total)
    if (c && this.now === c && t >= HOLD) this.settle(c)
    // Two knocks, and then nothing: a third one, or a note, would mean something else.
    const k = this.taps
    if (k.length && ear.total - k[k.length - 1].at > 500 * ms && (!this.now || this.now.kind)) {
      if (k.length === 2 && this.pair(k) && this.until !== Infinity) this.tell(k[1], { knock: true })          // Bobo saying “bum bum” does not count
      this.taps = []
    }
  }

  begin(at, rms) {
    const { ms, now: c } = this, was = this.loud(at - 45 * ms, at - 15 * ms), more = Math.sqrt(Math.max(0, rms * rms - was * was))
    if (c) {
      const top = c.top ?? this.peak(c.at, 50).top
      // One pluck often shows two attacks, a ringing string flickers, and somebody may be talking. Only another note is a new sound.
      if (at - c.at < 160 * ms ? was > 0.35 * top && rms < 1.5 * top : more < 0.3 * top) return
      if (!c.kind) this.look(c, at)
      this.drop(c)
    }
    this.now = { at, before: Math.max(1e-6, this.loud(at - 80 * ms, at - 30 * ms)), quiet: (at - this.last) / ms / 1000, last: this.last }
    this.last = at
  }
  drop(c) { if (c.kind === 'string') this.tell(c, { aim: 0 }); if (this.now === c) this.now = null }

  /** A first guess, a fifth of a second after the attack or at the next one: wood or string? */
  look(c, end) {
    const { ear, ms } = this
    c.kind = 'other'
    const { top, at } = this.peak(c.at, 110); c.top = top
    // A drum of the band, or only the moment before the sound that has just begun
    if (ear.band && (this.isDrum(at, top) || end - at < 40 * ms)) { this.last = c.last; if (this.now === c) this.now = null; return }
    if (this.isKnock(c, at, end)) { c.kind = 'knock'; c.at = at; if (this.now === c) this.now = null; this.taps.push(c); return }
    if (this.taps.length && top > 0.4 * this.taps[this.taps.length - 1].top) this.taps = []
    if (ear.expect || ear.plan) { if (this.now === c) this.now = null; return }          // while a note is awaited the strings belong to the music
    if (end - c.at < 170 * ms) return
    const m = this.spectrum(this.quick, end, 0.15), [midi, share] = this.pitch(this.added(m, this.spectrum(this.quick, c.at - 12 * ms, 0.15)))
    if (share > ONE) { c.kind = 'string'; this.tell(c, { aim: midi }) }
  }

  /** It has rung on without another note. What stayed the same all the time: one string, several, or nothing, as with a voice? */
  settle(c) {
    const { ear, ms } = this, old = this.spectrum(this.fine, c.at - 12 * ms, PART), first = this.spectrum(this.fine, c.at + (HOLD * 1000 - 10) * ms - PART * ear.sampleRate, PART), then = this.spectrum(this.fine, ear.total, PART)
    const sums = this.added(first.map((v, i) => Math.min(v, 1.6 * then[i])), old), a = this.added(first, old), size = first.length, [midi, share] = this.pitch(sums)
    c.midi = midi; c.share = share
    c.fade = midi && this.comb(this.sums(then), midi, size) / this.comb(this.sums(first), midi, size)
    c.rest = sums[size] / (a[size] + 1e-9)
    c.newer = this.most(this.fresh(then, first.map((v, i) => Math.max(v, old[i])), old)) / this.most(first)          // a soft note after a loud one
    const rang = c.fade > 0.1 && c.fade < 1.08 && c.newer < 0.09
    if (rang && share > PURE && c.rest > 0.4 && midi < 72) { this.now = null; return this.tell(c, { string: midi }) }
    if (rang && share < MANY && c.rest > 0.6) this.tell(c, { strum: true })
    this.drop(c)
  }

  // While Bobo is speaking himself, his voice covers the attacks. But a voice glides, and a string draws straight lines: overtones
  // that were not there a moment ago and then stay exactly where they are.

  /** Asked ten times a second: has an open string been ringing for half a second? */
  amid() {
    const { ear, ms, looks } = this
    looks.push(this.spectrum(this.fine, ear.total, PART)); if (looks.length > 8) looks.shift()
    if (looks.length < 8 || ear.total < this.calm) return
    const now = looks[7], mid = looks[4], old = looks[0].map((v, i) => Math.max(v, looks[1][i] * 0.5)), both = now.map((v, i) => Math.min(v, mid[i])), hz = TO / now.length
    let best = null
    for (let s = 1; s <= 6; s++) for (let d = -1.2; d <= 1.21; d += 0.06) {
      const f0 = hzOf(OPEN[s] + d); let lines = 0, sum = 0, was = 0, is = 0
      for (let n = 1; n <= 6; n++) {
        const x = n * f0 * Math.sqrt(1 + 6e-5 * n * n) / hz, k = Math.round(x); if (k > both.length - 16) break
        const top = Math.max(both[k - 1], both[k], both[k + 1]); let round = 0, c = 0
        for (let j = 5; j <= 12; j++) { round += both[k - j] + both[k + j]; c += 2 }
        const clear = top / (round / c + 1e-9), peak = both[k] >= both[k - 2] && both[k] >= both[k + 2]
        if (peak && clear > 5) { lines++; sum += Math.log(clear); is += now[k] + mid[k]; was += 2 * Math.max(old[k - 1], old[k], old[k + 1]) }
      }
      if (lines >= 3 && (!best || sum > best.sum)) best = { s, d, lines, sum, new: was / is, midi: OPEN[s] + d }
    }
    this.best = best
    const s = best && best.lines >= 4 && best.new < 0.7 && best.sum > 11          // none of Bobo's own recordings comes near this
    if (s) this.tell({ at: ear.total - 600 * ms }, { string: best.midi })
  }

  // Looking at the spectrum

  /** The strength of every pitch in the last `sec` seconds before `end`; the longer, the finer */
  spectrum(fft, end, sec) { const { ear } = this; return fft.magnitudes(ear.recent(Math.min(fft.n, Math.round(sec * ear.sampleRate)), Math.round(end))).subarray(0, Math.ceil(TO * fft.n / ear.sampleRate)) }
  sums(m) { const s = new Float64Array(m.length + 1), from = Math.floor(FROM / TO * m.length); for (let i = 0; i < m.length; i++) s[i + 1] = s[i] + (i < from ? 0 : m[i]); return s }
  /** What is new compared with an earlier look, without the hiss of the room */
  fresh(m, old, room = old) {
    const out = m.map((v, i) => Math.max(0, v - 1.1 * old[i])), w = Math.round(m.length / 18), top = this.most(out)
    for (let from = 0; from < m.length; from += w) {
      const hiss = [...room.subarray(from, from + w)].sort((a, b) => a - b)[w >> 2] ?? 0, least = Math.max(0.03 * top, 6 * hiss)
      for (let i = from; i < Math.min(m.length, from + w); i++) if (out[i] < least) out[i] = 0
    }
    return out
  }
  added(m, old) { return this.sums(this.fresh(m, old)) }
  most(m) { let top = 1e-9; for (const v of m) if (v > top) top = v; return top }
  /** How much of it lies on the overtones of a pitch */
  comb(sums, midi, size) {
    const f0 = hzOf(midi); let s = 0, done = 0
    for (let n = 1; n * f0 < TO; n++) {
      const x = n * f0 * Math.sqrt(1 + 6e-5 * n * n) / TO * size, w = 2.4 + 0.004 * x, a = Math.max(done, Math.round(x - w)), b = Math.min(size, Math.round(x + w) + 1)
      if (b > a) { s += sums[b] - sums[a]; done = b }
    }
    return s
  }
  /** The one pitch whose overtones explain it best, and how much of it. Of those that do nearly as well, the highest. */
  pitch(sums) {
    const size = sums.length - 1, all = sums[size], rows = []; let best = 0
    if (all < 1e-6) return [0, 0]
    for (let midi = 38.6; midi < 81; midi += 0.1) { const k = this.comb(sums, midi, size) / all; rows.push([midi, k]); if (k > best) best = k }
    let i = rows.length - 1; while (rows[i][1] < 0.9 * best) i--
    while (i > 0 && rows[i - 1][1] >= rows[i][1]) i--
    let j = i; while (j > 0 && rows[j - 1][1] > rows[i][1] - 1e-6) j--
    return rows[(i + j) >> 1]
  }

  // Knocking

  loud(from, to) { const x = this.ear.recent(Math.max(1, Math.round(to - from)), Math.round(to)); let e = 0; for (const v of x) e += v * v; return Math.sqrt(e / x.length) }
  /** The loudest moment soon after an attack, and where it began */
  peak(at, most) {
    const { ms } = this, row = []; for (let t = -40; t < most; t += 5) row.push(this.loud(at + t * ms, at + (t + 10) * ms))
    const top = Math.max(1e-9, ...row); return { top, at: at + (row.findIndex(v => v > 0.5 * top) * 5 - 38) * ms }
  }
  /** Wood sounds low and is over in a tenth of a second; a string rings on. */
  isKnock(c, at, end) {
    const { ear, ms } = this, rest = Math.min(170, (end - at) / ms - 12), before = c.before
    c.tail = Math.sqrt(Math.max(0, this.loud(at + (rest - 45) * ms, at + rest * ms) ** 2 - before ** 2)) / c.top
    c.rise = this.loud(at - 14 * ms, at - 4 * ms) / c.top          // a knuckle is loud at once; a mouth saying “bum bum” is not
    if (rest < 75 || c.top < 4 * before || c.top < 0.004 || c.tail > (rest > 140 ? 0.28 : 0.4) || c.rise > 0.3) return false
    const m = this.short.magnitudes(ear.recent(2048, Math.round(at + 2048 - 20 * ms))), bin = ear.sampleRate / 2048; let low = 0, sum = 1e-12
    for (let i = 2; i < 700; i++) { const e = m[i] ** 2; sum += e; if (i * bin < 450) low += e }
    return (c.low = low / sum) > 0.45
  }
  /** While the band plays: whatever is not clearly louder than what the band has just played there is the rest of it. */
  isDrum(at, top) {
    const { ear, ms } = this, { canceller, taken } = ear.band, x = ear.recent(Math.round(60 * ms), Math.round(at + 55 * ms), taken); let e = 0; for (const v of x) e += v * v
    return canceller.young || canceller.lost || top < Math.sqrt(e / x.length)
  }
  /** Knock, knock: about as loud, in the rhythm of somebody at the door, after a little quiet */
  pair([a, b]) { const gap = (b.at - a.at) / this.ms / 1000, k = a.top / b.top; return gap > 0.11 && gap < 0.46 && k > 0.3 && k < 3.3 && a.quiet > 0.4 }
}
