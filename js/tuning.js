// Tuning a string, without any drawing, so that test/tuner.js can turn the pegs of a pretend guitar with the very same rules.
import { OPEN, RealFFT, hzOf } from './ear.js'

const N = 8192, FAR = 260
const centsOf = (f, g) => 1200 * Math.log2(f / g)

/**
 * Measures one string slowly and exactly. The ear that follows a tune looks at 40 ms, which is quick but lost in a noisy room;
 * this looks at a third of a second, finds the overtones as separate peaks, and asks which string would explain them all.
 */
export class StringMeter {
  constructor(sampleRate) { this.sr = sampleRate; this.bin = sampleRate / N; this.fft = new RealFFT(N); this.top = Math.floor(2600 / this.bin); this.hum = null }

  /** x: the newest samples; midi: what the string should be. Answers {cents, sure}, or null when no such string is heard. */
  read(x, midi) {
    const mags = this.fft.magnitudes(x), peaks = this.peaks(mags), goal = hzOf(midi)
    if (!peaks.length) return null
    const all = peaks.reduce((s, p) => s + p.a, 0)
    let best = null
    for (const p of peaks.slice(0, 10)) for (let k = 1; k <= 8; k++) {
      const f0 = p.f / k, c = centsOf(f0, goal)
      // The mains hum at 50 or 60 Hz must never pass for a slack string: someone would tighten a good one until it snaps.
      if (c < -900 || c > 600 || Math.abs(f0 - 50) < 0.8 || Math.abs(f0 - 60) < 0.8) continue
      const fit = this.fit(peaks, p.f / k), share = fit.sum / all
      // All overtones must be there, not only every second or third: that would be a higher string.
      if (fit.n < 2 && fit.first < 0.8 * all || fit.odd < 0.1 * fit.sum || fit.other < 0.1 * fit.sum) continue
      const score = share - (Math.abs(c) > FAR ? 0.08 : 0)
      if (!best || score > best.score + 1e-6) best = { score, share, fit }
    }
    if (!best || best.share < 0.5) return null
    return { cents: centsOf(best.fit.pitch, goal), sure: best.share }
  }

  /** The clear peaks of the spectrum, strongest first, without what hums along all the time. */
  peaks(mags) {
    const { top, bin } = this, hum = this.hum ??= new Float32Array(top + 2), from = Math.floor(46 / bin), out = []
    const clean = new Float32Array(top + 2)
    for (let i = from; i < top + 2; i++) {
      hum[i] = hum[i] === 0 ? mags[i] : mags[i] < hum[i] ? hum[i] * 0.94 + mags[i] * 0.06 : hum[i] * 1.004
      clean[i] = Math.max(0, mags[i] - 1.6 * hum[i])
    }
    let most = 0
    for (let i = from; i < top; i++) if (clean[i] > most) most = clean[i]
    for (let b = from; b < top; b += 48) {
      const part = Array.from(mags.subarray(b, Math.min(top, b + 48))).sort((p, q) => p - q), floor = part[part.length >> 1]
      for (let i = Math.max(from + 1, b); i < Math.min(top, b + 48); i++) {
        const m = clean[i]
        if (m < 0.02 * most || m < 3.2 * floor || m < clean[i - 1] || m <= clean[i + 1]) continue
        const l = Math.log(mags[i - 1] + 1e-9), c = Math.log(mags[i] + 1e-9), r = Math.log(mags[i + 1] + 1e-9), d = l - 2 * c + r
        out.push({ f: (i + (d < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (l - r) / d)) : 0)) * bin, a: m ** 0.7 })
      }
    }
    return out.sort((p, q) => q.a - p.a).slice(0, 24)
  }

  /** How well a string of this pitch explains the peaks, and the pitch that suits them best. A stiff string's overtones lie a little high. */
  fit(peaks, f0) {
    let sum = 0, odd = 0, other = 0, first = 0, n = 0, w0 = 0, w1 = 0, w2 = 0, y0 = 0, y1 = 0
    const taken = new Map()
    for (const p of peaks) {
      const k = Math.round(p.f / f0)
      if (k < 1 || k > 14) continue
      const c = centsOf(p.f / k, f0)
      if (Math.abs(p.f - k * f0) > 1.6 * this.bin + 0.02 * k * f0 || c < -30 || c > 45 || taken.has(k)) continue
      taken.set(k, p); sum += p.a; n++
      if (k % 2) odd += p.a; if (k % 3) other += p.a; if (k === 1) first = p.a
      const w = p.a * k * k / (1 + 0.02 * k * k * k), q = k * k - 1
      w0 += w; w1 += w * q; w2 += w * q * q; y0 += w * c; y1 += w * q * c
    }
    // Two unknowns: the pitch, and the stiffness that stretches the overtones with the square of their number.
    const det = w0 * w2 - w1 * w1
    let stretch = n >= 3 && det > 1e-6 * w0 * w2 ? (w0 * y1 - w1 * y0) / det : 0
    stretch = Math.max(0, Math.min(0.35, stretch))
    return { sum, odd, other, first, n, pitch: f0 * 2 ** ((w0 ? (y0 - stretch * w1) / w0 : 0) / 1200) }
  }
}

export const CLOSE = 4, HERE = 2.5         // cents: closer than CLOSE counts as in tune, but the needle guides to the very middle

export class Tuning {
  constructor(close = CLOSE) { this.close = close; this.good = new Set(); this.resting = 0; this.choose(6) }
  choose(string) { this.string = string; this.shown = 0; this.last = -9; this.recent = []; this.misses = 0; this.doubt = 0; this.other = null; this.farFor = 0; this.hushed = Infinity; this.plucked = false }
  /** Something was heard a moment ago. */
  live(now) { return now - this.last < 1 }
  /** Where the needle stands, in cents. */
  get off() { return Math.max(-120, Math.min(120, this.shown)) }
  /** pluck | good | here | low | high | wait | far low | far high | other (this.other then says which string it sounded like) */
  state(now) {
    if (!this.live(now)) return this.good.has(this.string) ? 'good' : 'pluck'
    // Once it is right the word stands: 'a little low' would send the hand back to the peg.
    if (this.good.has(this.string) && (now < this.resting || Math.abs(this.shown) < this.close)) return 'good'
    // Nobody should tighten a string on the word of a moment: it could snap.
    if (Math.abs(this.shown) >= FAR && this.farFor < 7) return 'wait'
    if (this.other) return 'other'
    if (Math.abs(this.shown) >= FAR) return this.shown < 0 ? 'far low' : 'far high'
    return Math.abs(this.off) < HERE ? 'here' : this.off < 0 ? 'low' : 'high'
  }
  /** Take in what the meter says (null: nothing certain), about every 45 ms. Answers 'good' once a string has become right, 'lost' when a right one is no longer. */
  hear(reading, now, busy = false, loud = 1) {
    // The string before may still be ringing. Only a new pluck, a jump in loudness, is about this string.
    if (!this.plucked) { this.hushed = Math.min(this.hushed, loud); if (loud < this.hushed * 1.6 + 0.0008) return; this.plucked = true }
    if (now < this.resting) {
      // A hand may still have been on the peg: the string has to stay right for this moment too.
      if (!reading || busy || !this.good.has(this.string)) return
      this.doubt = Math.abs(reading.cents) > 8 ? this.doubt + 1 : 0
      if (this.doubt) this.resting = Math.max(this.resting, now + 0.25)          // look again before going on
      if (this.doubt < 4) return
      this.good.delete(this.string); this.resting = 0; this.recent = []; this.doubt = 0; this.shown = reading.cents; this.last = now
      return 'lost'
    }
    if (!reading || busy) { if (++this.misses > 3) this.recent = []; return }
    this.misses = 0
    const { cents } = reading, fresh = !this.live(now)
    // One odd reading, at the attack or from a voice, must not turn the needle round.
    if (!fresh && Math.abs(cents - this.shown) > 60 && ++this.doubt < 4) return
    if (fresh && ++this.doubt < 2) return
    const jump = fresh || this.doubt >= 4
    this.doubt = 0
    if (jump) { this.shown = cents; this.recent = [] }
    this.last = now; this.shown += (cents - this.shown) * 0.45
    this.recent.push(cents); if (this.recent.length > 10) this.recent.shift()
    this.farFor = Math.abs(this.shown) < FAR ? 0 : this.farFor + 1
    // Far away, it may be that another string was plucked.
    const sounds = OPEN[this.string] + this.shown / 100
    this.other = Math.abs(this.shown) < FAR ? null : [1, 2, 3, 4, 5, 6].find(s => s !== this.string && Math.abs(OPEN[s] - sounds) < 0.5) ?? null
    const lost = Math.abs(this.shown) > 15 && this.good.delete(this.string)
    // Right means right and at rest: not merely passing through while the peg still turns.
    if (this.recent.length === 10 && !this.good.has(this.string)) {
      const mid = a => [...a].sort((p, q) => p - q)[2], early = mid(this.recent.slice(0, 5)), late = mid(this.recent.slice(5))
      if (Math.abs(early) < this.close && Math.abs(late) < this.close && Math.abs(late - early) < 1.3) { this.good.add(this.string); this.recent = []; this.resting = now + 0.9; return 'good' }
    }
    if (lost) return 'lost'
  }
  /** The next string to do, thickest first. */
  get next() { return [6, 5, 4, 3, 2, 1].find(s => !this.good.has(s)) }
}
