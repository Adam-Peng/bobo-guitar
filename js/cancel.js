// The page plays music and listens at the same time, so its own loudspeaker comes back through the microphone. The page knows
// exactly what it is playing; this learns how speaker, room and microphone change that sound, and takes it away again.
// What is left is the guitar. (The browser's own echo canceller is made for speech and would eat the strings as well.)
//
// A partitioned frequency-domain Kalman filter: it learns quickly while only the band plays, and hardly at all while the guitar
// is louder than what it still gets wrong, so playing along does not spoil it.

export const BLOCK = 256
const N = 2 * BLOCK, HALF = BLOCK + 1
const REHEARSE = 9, TOP = 1

const COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), SIN = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin(2 * Math.PI * i / N))
const REV = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 1, k = N >> 1; b < N; b <<= 1, k >>= 1) if (i & b) r |= k; return r })
/** In place; `back` is the inverse without the division by N. */
function fft(re, im, back) {
  for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
  for (let size = 2; size <= N; size *= 2) {
    const half = size >> 1, stride = N / size
    for (let k = 0; k < half; k++) {
      const c = COS[k * stride], s = back ? SIN[k * stride] : -SIN[k * stride]
      for (let i = k; i < N; i += size) { const j = i + half, a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c; re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b }
    }
  }
}

export class Canceller {
  /** `reach`: the longest way from the page through the room and back, in seconds. */
  constructor(rate, reach = 0.36) {
    this.rate = rate; this.P = Math.ceil(reach * rate / BLOCK / 2) * 2
    const make = () => Array.from({ length: this.P }, () => new Float64Array(HALF))
    this.bad = 0; this.restarts = 0; this.age = 0
    this.S = Math.max(4 * this.P, Math.ceil(6 * rate / BLOCK)); this.count = 0; this.seed = 7; this.b2 = new Float64Array(BLOCK); this.er = new Float64Array(HALF); this.ei = new Float64Array(HALF); this.yr = new Float64Array(HALF); this.yi = new Float64Array(HALF); this.seen = new Float64Array(HALF)
    this.past = Array.from({ length: this.S }, () => ({ mic: new Float32Array(BLOCK), noise: new Float64Array(HALF) }))
    this.xr = Array.from({ length: this.S }, () => new Float64Array(HALF)); this.xi = Array.from({ length: this.S }, () => new Float64Array(HALF)); this.hr = make(); this.hi = make(); this.v = make()          // what was played, the way it takes, how unsure that is
    for (const v of this.v) v.fill(1)
    this.at = 0; this.last = new Float64Array(BLOCK); this.noise = new Float64Array(HALF)
    this.a = new Float64Array(N); this.b = new Float64Array(N); this.quiet = 1e9
    this.echo = new Float64Array(HALF); this.left = 0.3; this.rest = 0          // how much of the echo is not understood, and what that is worth now
    this.power = 0
  }
  /** Everything learned about the room is forgotten. What was heard and played is kept, so it soon knows it again. */
  forget() {
    for (const h of [...this.hr, ...this.hi]) h.fill(0)
    for (const v of this.v) v.fill(1)
    this.noise.fill(0); this.left = 0.3; this.power = 0; this.rest = 0; this.bad = 0; this.age = 0; this.restarts++
  }
  /** Has anything been played that may still be in the room? */
  get idle() { return this.quiet > this.P + 4 }

  /** In the first seconds it still guesses. */
  get young() { return this.count * BLOCK < 9 * this.rate }

  /** One block of the microphone and of what was played at that time: the microphone without it, in place. */
  run(mic, played) {
    let loud = 0
    for (let i = 0; i < BLOCK; i++) loud = Math.max(loud, Math.abs(played[i]))
    this.quiet = loud > 1e-5 ? 0 : this.quiet + 1
    const { P, a, b, last } = this
    if (this.idle) { for (let i = 0; i < BLOCK; i++) last[i] = played[i]; this.rest = 0; this.lost = false; return mic }
    this.at = this.count % this.S
    for (let i = 0; i < BLOCK; i++) { a[i] = last[i]; a[i + BLOCK] = last[i] = played[i] }
    b.fill(0); fft(a, b, false)
    const X = this.xr[this.at], Xi = this.xi[this.at]
    for (let k = 0; k < HALF; k++) { X[k] = a[k]; Xi[k] = b[k] }

    // What of it should be in the microphone now
    this.guess(this.at)
    let was = 0, is = 0, heard = 0
    const out = new Float32Array(BLOCK)
    for (let i = 0; i < BLOCK; i++) { const y = a[i + BLOCK]; out[i] = mic[i] - y; was += y * y; is += out[i] * out[i]; heard += mic[i] * mic[i] }
    // Never make it louder than it was: right at the start, or when something has moved, it may guess badly.
    this.lost = !(is <= heard * 1.05)
    // Far worse than nothing, and not just for a moment: it has gone astray, and would not find back by itself.
    this.loudest = Math.max(heard, (this.loudest ?? 0) * 0.99); this.bad = is > this.loudest * 2 && is > 1e-4 * BLOCK ? this.bad + 1 : 0
    if (!Number.isFinite(is) || this.bad > 6 && this.age * BLOCK > this.rate) { this.forget(); return mic }

    // Learn from what is left, and then again from some of what was heard before: nothing teaches better than a second look.
    const noise = this.noise
    this.spectrum(out)
    for (let k = 0; k < HALF; k++) { const e = this.er[k] ** 2 + this.ei[k] ** 2; noise[k] = e > noise[k] ? 0.5 * noise[k] + 0.5 * e : 0.86 * noise[k] + 0.14 * e }
    this.learn(this.at, noise, true)
    const S = this.S, now = this.count % S, m = this.past[now]; m.mic.set(mic); m.noise.set(noise); this.count++; this.age++
    const have = Math.min(this.count, S - P - 1)
    for (let r = 0; r < 2 && have > 8 && this.age * BLOCK < REHEARSE * this.rate; r++) {
      this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff
      const back = 1 + Math.floor(this.seed / 0x7fffffff * (have - 1)), j = (now - back + S) % S, old = this.past[j]
      this.guess(j); const y = this.b2
      for (let i = 0; i < BLOCK; i++) y[i] = old.mic[i] - this.a[i + BLOCK]
      this.spectrum(y)
      for (let k = 0; k < HALF; k++) { const e = this.er[k] ** 2 + this.ei[k] ** 2; old.noise[k] = Math.min(old.noise[k], 0.7 * old.noise[k] + 0.3 * e) }
      this.learn(j, old.noise, false)
    }
    // How much of the echo stays behind is best seen when nobody plays: the lowest value of late.
    this.power = Math.max(was / BLOCK, this.power * 0.93)
    if (was / BLOCK > 1e-9) { const r = Math.min(1, is / was); this.left = r < this.left ? this.left * 0.8 + r * 0.2 : Math.min(1, this.left * 1.0015) }
    this.rest = Math.sqrt(this.power * this.left)
    return this.lost ? mic : out
  }
  guess(at) {
    const { P, S, yr, yi, seen } = this; yr.fill(0); yi.fill(0); seen.fill(0)
    for (let p = 0; p < P; p++) {
      const q = (at - p + S) % S, xr = this.xr[q], xi = this.xi[q], hr = this.hr[p], hi = this.hi[p], v = this.v[p]
      for (let k = 0; k < HALF; k++) { yr[k] += xr[k] * hr[k] - xi[k] * hi[k]; yi[k] += xr[k] * hi[k] + xi[k] * hr[k]; seen[k] += (xr[k] * xr[k] + xi[k] * xi[k]) * v[k] }
    }
    this.back(yr, yi, this.a, this.b)
  }
  spectrum(e) { const { a, b } = this; a.fill(0); b.fill(0); for (let i = 0; i < BLOCK; i++) a[i + BLOCK] = e[i]; fft(a, b, false); for (let k = 0; k < HALF; k++) { this.er[k] = a[k]; this.ei[k] = b[k] } }
  learn(at, noise, fresh) {
    const { P, S, a, b, er, ei, seen } = this, A = 0.9998, U = fresh ? 0.5 : 1.5          // a second look counts less, or it would overshoot
    for (let p = 0; p < P; p += 2) {
      // Two partitions share one transform, as each of them is real in time.
      a.fill(0); b.fill(0)
      for (let s = 0; s < 2; s++) {
        const q = (at - p - s + S) % S, xr = this.xr[q], xi = this.xi[q], v = this.v[p + s], hr = this.hr[p + s], hi = this.hi[p + s]
        for (let k = 0; k < HALF; k++) {
          const g = v[k] / (U * seen[k] + noise[k] + 1e-9), gr = g * (xr[k] * er[k] + xi[k] * ei[k]), gi = g * (xr[k] * ei[k] - xi[k] * er[k])
          if (fresh) v[k] = A * (1 - U * g * (xr[k] * xr[k] + xi[k] * xi[k])) * v[k] + (1 - A) * Math.min(TOP, hr[k] * hr[k] + hi[k] * hi[k])
          if (s) { a[k] -= gi; b[k] += gr; if (k && k < BLOCK) { a[N - k] += gi; b[N - k] += gr } } else { a[k] += gr; b[k] += gi; if (k && k < BLOCK) { a[N - k] += gr; b[N - k] -= gi } }
        }
      }
      fft(a, b, true)
      for (let i = 0; i < BLOCK; i++) { a[i] /= N; b[i] /= N; a[i + BLOCK] = b[i + BLOCK] = 0 }
      fft(a, b, false)
      const h0 = this.hr[p], i0 = this.hi[p], h1 = this.hr[p + 1], i1 = this.hi[p + 1]
      for (let k = 0; k < HALF; k++) { const m = (N - k) % N; h0[k] += (a[k] + a[m]) / 2; i0[k] += (b[k] - b[m]) / 2; h1[k] += (b[k] + b[m]) / 2; i1[k] += (a[m] - a[k]) / 2 }
    }
  }
  back(yr, yi, a, b) {
    for (let k = 0; k < HALF; k++) { a[k] = yr[k] / N; b[k] = yi[k] / N; if (k && k < BLOCK) { a[N - k] = yr[k] / N; b[N - k] = -yi[k] / N } }
    fft(a, b, true)
  }
  /** How late the sound comes back, in seconds: where the way it takes begins. Null as long as that is not clear. */
  delay() {
    const { P, a, b } = this, h = new Float64Array(P * BLOCK)
    for (let p = 0; p < P; p++) { this.back(this.hr[p], this.hi[p], a, b); for (let i = 0; i < BLOCK; i++) h[p * BLOCK + i] = a[i] }
    let top = 0, all = 0
    for (const x of h) { top = Math.max(top, Math.abs(x)); all += Math.abs(x) }
    if (!(top > 12 * all / h.length)) return null
    return h.findIndex(x => Math.abs(x) > 0.45 * top) / this.rate
  }
}
