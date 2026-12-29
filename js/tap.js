// Runs on the audio thread and does as little as possible: it hands the microphone samples to the listening worker, together with
// what the page itself was playing at that moment (the second input).
class Tap extends AudioWorkletProcessor {
  constructor() {
    super()
    this.data = new Float32Array(512); this.own = new Float32Array(512); this.n = 0; this.frame = 0; this.loud = false
    this.port.onmessage = e => { this.out = e.data.port }
  }
  process([input, played]) {
    const x = input[0], y = played?.[0]
    if (!x || !this.out) return true
    if (this.n === 0) this.frame = currentFrame
    this.data.set(x, this.n)
    if (y) { this.own.set(y, this.n); this.loud = true } else this.own.fill(0, this.n, this.n + x.length)
    this.n += x.length
    if (this.n >= 512) {
      const m = { frame: this.frame, data: this.data }, go = [this.data.buffer]
      if (this.loud) { m.own = this.own; go.push(this.own.buffer); this.own = new Float32Array(512); this.loud = false }
      this.out.postMessage(m, go)
      this.data = new Float32Array(512); this.n = 0
    }
    return true
  }
}
try { registerProcessor('tap', Tap) } catch { /* a second try found it already here */ }
