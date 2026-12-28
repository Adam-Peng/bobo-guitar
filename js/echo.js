// How late does a sound from the speaker come back through the microphone? The count-in clicks answer that by themselves,
// so a child playing in time is judged fairly on any device, with nothing to set up.
export class ClickFinder {
  constructor(rate) { this.rate = rate; this.jobs = [] }
  /** clicks: [{at: seconds, hz}] in the time of the audio clock. */
  expect(clicks, done) {
    this.jobs = clicks.map(c => ({ ...c, data: new Float32Array(Math.ceil(0.5 * this.rate)), n: 0 }))
    this.found = []; this.done = done
  }
  /** Samples that were captured from `time` on. */
  feed(time, x) {
    if (!this.jobs.length) return
    for (const j of this.jobs) {
      const from = Math.round((j.at - time) * this.rate) + j.n
      if (from >= x.length || j.full) continue
      if (from < 0) { j.full = true; j.bad = true; continue }           // missed some sound: this click tells nothing
      const part = x.subarray(from, Math.min(x.length, from + j.data.length - j.n))
      j.data.set(part, j.n); j.n += part.length
      if (j.n >= j.data.length) { j.full = true; const d = this.find(j); if (d !== null) this.found.push(d) }
    }
    if (this.jobs.every(j => j.full)) { this.jobs = []; this.done?.(this.agree()) }
  }
  /** Matched filter for a decaying tone; how clearly it stands out decides whether to trust it. */
  find({ data, hz }) {
    const sr = this.rate, len = Math.floor(0.02 * sr), hop = Math.max(1, Math.round(sr / 4000)), w = 2 * Math.PI * hz / sr
    const c = new Float32Array(len), s = new Float32Array(len)
    for (let i = 0; i < len; i++) { const g = Math.exp(-i / sr * 170); c[i] = Math.cos(w * i) * g; s[i] = Math.sin(w * i) * g }
    const env = []
    for (let p = 0; p + len < data.length; p += hop) {
      let a = 0, b = 0
      for (let i = 0; i < len; i++) { a += data[p + i] * c[i]; b += data[p + i] * s[i] }
      env.push(Math.hypot(a, b))
    }
    let k = 0
    for (let i = 1; i < env.length; i++) if (env[i] > env[k]) k = i
    const middle = [...env].sort((a, b) => a - b)[env.length >> 1]
    return env[k] > middle * 8 && env[k] > 1e-4 ? k * hop / sr : null
  }
  /** The clicks must agree with each other; a clap or a word in between cannot. */
  agree() {
    const f = this.found
    if (f.length < 2) return null
    const near = f.map(d => f.filter(e => Math.abs(e - d) < 0.006)), best = near.reduce((a, b) => b.length > a.length ? b : a)
    return best.length >= 2 && best.length > f.length / 2 ? best.reduce((a, b) => a + b, 0) / best.length : null
  }
}
