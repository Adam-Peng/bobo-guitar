// A small plucked-string model (Karplus-Strong with a pluck point, two string polarisations and a wooden body),
// so no recorded samples are needed. Port of Core/GuitarSynth.swift.
import { Biquad, hzOf } from './ear.js'

export function random(seed) {
  let a = seed >>> 0
  return () => {
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

export function pluck(midi, sr, seconds = 3.2, softness = 0.45) {
  const f0 = hzOf(midi), count = Math.floor(seconds * sr), rnd = random(7 + midi * 977)
  // Excitation: a short noise burst, darker for softer plucks, notched by the pluck point.
  const period = Math.floor(sr / f0), burst = new Float64Array(period)
  let lp = 0, mean = 0
  for (let i = 0; i < period; i++) { lp += (1 - softness) * (rnd() * 2 - 1 - lp); burst[i] = lp; mean += lp / period }
  const notch = Math.max(1, Math.floor(period * 0.19))
  const excite = burst.map((v, i) => v - mean - 0.85 * (burst[(i + period - notch) % period] - mean))

  const t60 = Math.max(1.6, 5.2 - (midi - 40) * 0.09)
  const a = string(excite, f0 * 1.0003, sr, count, t60), b = string(excite, f0 * 0.9995, sr, count, t60 * 0.55)
  // Body: a few wooden resonances in parallel with the dry string.
  const body = [[102, 14, 0.55], [204, 18, 0.5], [392, 16, 0.32], [2300, 2, 0.12]].map(([f, q, g]) => [Biquad.bandpass(f, q, sr), g * 2])
  const top = Biquad.lowpass(5200, 0.7, sr), wet = new Float64Array(count)
  let peak = 1e-9
  for (let i = 0; i < count; i++) {
    const dry = 0.62 * a[i] + 0.38 * b[i]
    let v = dry
    for (const [bp, g] of body) v += g * bp.run(dry)
    v = wet[i] = top.run(v)
    if (v > peak) peak = v; else if (-v > peak) peak = -v
  }
  const attack = Math.floor(0.0015 * sr), release = Math.floor(0.08 * sr), out = new Float32Array(count)
  for (let i = 0; i < count; i++) out[i] = wet[i] * 0.8 / peak * Math.min(1, i / attack, (count - i) / release)
  return out
}

function string(excite, f0, sr, count, t60) {
  const damping = 0.5 - 0.32 * Math.min(1, f0 / 700)            // higher strings keep more brightness per pass
  const total = sr / f0 - damping
  let whole = Math.floor(total), frac = total - whole
  if (frac < 0.1) { whole--; frac++ }
  const ap = (1 - frac) / (1 + frac), gain = 10 ** (-3 / (t60 * f0))
  const line = new Float64Array(whole), out = new Float64Array(count)
  for (let i = 0; i < Math.min(whole, excite.length); i++) line[i] = excite[i]
  let p = 0, prev = 0, apX = 0, apY = 0
  for (let i = 0; i < count; i++) {
    const x = out[i] = line[p], filtered = gain * ((1 - damping) * x + damping * prev)
    prev = x
    const y = ap * filtered + apX - ap * apY
    apX = filtered; apY = y
    line[p] = y
    if (++p === whole) p = 0
  }
  return out
}

/** The metronome's click. */
export function click(accent, sr) {
  const f = accent ? 2400 : 1800, out = new Float32Array(Math.floor(0.035 * sr))
  for (let i = 0; i < out.length; i++) { const t = i / sr; out[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 170) }
  return out
}
