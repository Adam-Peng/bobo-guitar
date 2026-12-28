// Runs on the audio thread and does as little as possible: it hands the microphone samples to the listening worker.
class Tap extends AudioWorkletProcessor {
  constructor() {
    super()
    this.data = new Float32Array(512); this.n = 0; this.frame = 0
    this.port.onmessage = e => { this.out = e.data.port }
  }
  process([input]) {
    const x = input[0]
    if (!x || !this.out) return true
    if (this.n === 0) this.frame = currentFrame
    this.data.set(x, this.n)
    this.n += x.length
    if (this.n >= 512) {
      this.out.postMessage({ frame: this.frame, data: this.data }, [this.data.buffer])
      this.data = new Float32Array(512); this.n = 0
    }
    return true
  }
}
try { registerProcessor('tap', Tap) } catch { /* a second try found it already here */ }
