// The band: drums, bass, electric piano and strings, made here note by note for every song, so nothing has to be loaded and it
// plays at any speed. A drummer begins alone. That is how bands start, and while the drums play the ear learns what the
// loudspeaker sounds like in this room (cancel.js), so that later it can hear the guitar through the music.
import { hzOf, Biquad } from './ear.js'
import { random } from './synth.js'

/** Chords for every bar, evenly spread, or with their length in beats. Bars begin after the pickup. Songs made of chords bring their own. */
const PARTS = {
  rain: ['soft', 'Em | Cmaj7 | G | Bm | Em | Cmaj7 | Em | G'],
  frog: ['pop', 'G | Em | G | Em | C | G | G | Em'],
  buns: ['pop', 'C:1 G:1 C:2 | C:1 G:1 C:2 | C G | C:1 G:1 C:2'],
  lamb: ['pop', 'C | C | G | C | C | C | G | C'],
  bee: ['pop', 'C | G | C | G | C | G | C | C | G | G | C | C | C | G | C G | C'],
  ode: ['pop', 'C | C:3 G:1 | Am | G | C | C:3 G:1 | Am | G C'],
  bells: ['march', 'C | C | C | C | F | C | D7 | G | C | C | C | C | F | C | G | C'],
  saints: ['march', 'C | C | C | C | C | C | G | G | C | C7 | F | F | C | C G | C'],
  star: ['soft', 'G | C G | C G | D G | G C | G D | G C | G D | G | C G | C G | D G'],
  bridge: ['march', 'G | G | D | G | G | G | D | G'],
  boat: ['sway', 'G | G | G | G | G | G | D | G'],
  cake: ['waltz', 'C | G | G | C | C | F | C:2 G:1 | C'],
  joy2: ['pop', 'C | C:3 G:1 | Am | G | C | C:3 G:1 | Am | G C | G C | G C | G E | Am:1 D:1 G:2 | C | C:3 G:1 | Am | G C'],
  tiger: ['march', 'G | G | G | G | G | G | G:1 D:1 G:2 | G:1 D:1 G:2'],
  barn: ['march', 'G | C G | G D | G | G | C G | G D | G'],
  jasmine: ['soft', 'G Em | G | G Em | G | G | C G | Em D | Em | G D | G | Am Em | G | Am Em | G'],
  elephant: ['stomp', 'Em | Em | Em | Am | Am | G | Em | Em'],
  train: ['shuffle', 'E7 | E7 | A7 | E7 | B7 A7 | E7 | E7 B7 | E7'],
  sleeves: ['sway', 'Am | G | Am | E | Am | G | Am E | Am | C | G | Am | E | C | G | Am E | Am'],
  elise: ['sway', 'E | Am | E | Am | E | Am | E | Am'],
  city: ['drive', 'Am | F | C | G | Am | F | C | G | F | G | Am | C | F | G | Am | Am'],
  sunny: ['drive', 'C | G | Am | F | C | G | F | C | Am | F | C | G | F | G | C | C'],
}
const STYLE = { boatC: 'sway', lambC: 'pop', sailor: 'march', starC: 'soft' }
const ROOT = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }
export function tonesOf(name) {
  const [, root, minor, more] = /^([A-G]#?)(m(?!aj))?(maj7|7)?$/.exec(name), r = ROOT[root]
  return { root: r, tones: [0, minor ? 3 : 4, 7, ...(more === '7' ? [10] : more ? [11] : [])].map(d => (r + d) % 12) }
}
/** [{start, length, name}] in beats, for a whole song */
export function harmony(song) {
  song = song.base ?? song          // all four levels go with the same chords
  const { meter, pickup } = song, out = [], given = song.parts ?? PARTS[song.id]
  if (!given) {          // the chords the child strums; the same one again is no change
    for (const b of song.chart.playable) { const name = b.cue.chord.label, last = out[out.length - 1]; if (last?.name === name) last.length = b.start + b.length - last.start; else out.push({ start: b.start, length: b.length, name }) }
    return out
  }
  given[1].split('|').forEach((bar, i) => {
    const list = bar.trim().split(/\s+/).map(w => w.split(':')); let t = pickup % meter + i * meter
    for (const [name, len] of list) { const length = len ? Number(len) : meter / list.length; out.push({ start: t, length, name }); t += length }
  })
  return out
}
export const styleOf = song => { song = song.base ?? song; return (song.parts ?? PARTS[song.id])?.[0] ?? STYLE[song.id] ?? 'pop' }

/** Everything the band plays, [{at, kind, midi, gain, len}] in beats; the song begins at 0 and the drummer some bars before. */
export function arrange(song, { spb, lead = 0 }) {
  const { meter, pickup, chart } = song, style = styleOf(song), first = pickup % meter, bar = meter * spb, rnd = random([...(song.base ?? song).id].reduce((n, c) => n * 31 + c.charCodeAt(0) | 0, 7)), out = []
  // At least four seconds before the first note, in whole bars: the first with drums only.
  let intro = 2; while (intro * bar - first * spb < 4.2) intro++
  if ((intro - 1) * bar - first * spb > 5.5) intro--
  const begin = first - intro * meter, chords = harmony(song), end = chart.length, bars = Math.round((end - first) / meter - 0.01), low = Math.min(...chart.playable.flatMap(b => b.cue.spots.map(s => s.midi))) < 47 && !song.usesChords
  const put = (at, kind, gain, midi = 0, len = 0) => { if (at >= begin - 0.01 && at < end + 0.01) out.push({ at, kind, midi, gain: gain * (0.92 + 0.16 * rnd()), len }) }
  const six = meter === 6, swing = style === 'shuffle' ? 2 / 3 : 0.5, half = spb > 0.9 && style !== 'shuffle' ? 0.25 : 0.5          // slow music gets more strokes in between, or it would fall apart
  const chordAt = t => { const x = t < first ? null : chords.find(c => t >= c.start - 0.01 && t < c.start + c.length - 0.01); return x ?? chords[0] }

  for (let n = -intro; n < bars; n++) {
    const t = first + n * meter, last = n === bars - 1, alone = n === -intro, fill = !last && (n + 1) % 4 === 0
    if (last) { put(t, 'kick', 1); put(t, 'crash', 0.5); continue }
    if (alone) {          // the drummer: loud and full of different sounds, so that the ear learns quickly
      const each = six ? 1 : 0.5
      for (let b = 0; b < meter - 0.01; b += each) put(t + b, 'shaker', b % 1 ? 0.8 : 1)
      for (let b = 0; b < meter - 0.01; b += six ? 3 : 1) { put(t + b, 'kick', 1); if (six || b % 2 === 1 || meter === 3 && b) put(t + b + (six ? 1.5 : 0), 'snare', 0.8) }
      for (const b of six ? [4, 4.5, 5, 5.5] : [meter - 1, meter - 0.5]) put(t + b, 'snare', 0.7)
      continue
    }
    if (n === -intro + 1 || n === 0 || n > 0 && n % 8 === 0) put(t, 'crash', 0.45)
    if (six) {
      put(t, 'kick', 1); put(t + 3, 'snare', style === 'sway' ? 0.55 : 0.8); for (let b = 0; b < 6; b++) put(t + b, 'hat', b % 3 ? 0.45 : 0.8)
      if (fill) for (const b of [4, 5]) put(t + b, 'snare', 0.45)
    } else if (meter === 3) {
      put(t, 'kick', 1); for (const b of [1, 2]) { put(t + b, 'snare', 0.35); put(t + b, 'hat', 0.7) } if (fill) put(t + 2.5, 'snare', 0.4)
    } else if (style === 'soft') {
      put(t, 'kick', 0.8); put(t + 2.5, 'kick', 0.5); put(t + 2, 'snare', 0.4); for (let b = 0; b < 4; b += half) put(t + b, 'shaker', b % 1 ? 0.35 : 0.6)
    } else if (style === 'march') {
      for (const b of [0, 2]) put(t + b, 'kick', 1); for (const b of [1, 3]) put(t + b, 'snare', 0.75); for (let b = 0; b < 4; b += half) put(t + b, 'hat', b % 1 ? 0.45 : 0.7); if (fill) for (const b of [3.25, 3.5, 3.75]) put(t + b, 'snare', 0.5)
    } else if (style === 'stomp' || style === 'shuffle') {
      for (const b of [0, 2]) put(t + b, 'kick', 1); for (const b of [1, 3]) put(t + b, 'snare', 0.8); for (let b = 0; b < 4; b++) { put(t + b, 'hat', 0.75); put(t + b + swing, 'hat', 0.45) } if (fill) put(t + 3 + swing, 'snare', 0.5)
    } else {          // pop and drive
      for (const b of style === 'drive' ? [0, 1, 2, 3] : [0, 2, 2.5]) put(t + b, 'kick', b % 1 ? 0.7 : 1); for (const b of [1, 3]) put(t + b, 'snare', 0.8); for (let b = 0; b < 4; b += half) put(t + b, 'hat', b % 1 === 0.5 ? 0.8 : 0.5)
      if (fill) for (const b of [3.5, 3.75]) put(t + b, 'snare', 0.55)
    }
  }
  // Bass, piano and strings, chord by chord. While the drums are alone they wait.
  const parts = [], start = first - (intro - 1) * meter
  for (let t = start; t < first - 0.01; t += meter) parts.push({ start: t, length: meter, name: chords[0].name })
  for (const c of chords) for (let t = c.start; t < c.start + c.length - 0.01; t += meter) parts.push({ start: t, length: Math.min(meter, c.start + c.length - t), name: c.name })
  let before = 69
  for (const c of parts) {
    const { root, tones } = tonesOf(c.name), t = c.start, len = c.length, last = t + len > end - 0.02, bass = 40 + (root + 8) % 12, fifth = bass + (bass + 7 > 50 ? -5 : 7)
    // Voices stay close to where they were, in the octave above the tunes.
    const voices = tones.map(p => { let m = 60 + p; while (m < before - 6) m += 12; while (m > before + 6) m -= 12; return Math.max(64, m > 79 ? m - 12 : m) }).sort((a, b) => a - b)
    before = Math.round(voices.reduce((a, b) => a + b, 0) / voices.length * 0.5 + 35)
    for (const m of voices) put(t, 'pad', 0.5, m, len)
    if (last) { for (const m of voices) put(t, 'keys', 0.9, m, len); if (!low) put(t, 'bass', 1, bass, len); continue }
    const play = (list, kind, f) => { for (const b of list) if (b < len - 0.01) f(t + b, b) }
    if (!low) {
      if (six) play([0, 3], 'bass', (at, b) => put(at, 'bass', 1, b ? fifth : bass, 2.6))
      else if (meter === 3) put(t, 'bass', 1, bass, Math.min(len, 2.4))
      else if (style === 'drive') play([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 'bass', at => put(at, 'bass', 0.9, bass, 0.45))
      else if (style === 'march') play([0, 2], 'bass', (at, b) => put(at, 'bass', 1, b ? fifth : bass, 0.9))
      else if (style === 'soft') play([0, 2.5], 'bass', at => put(at, 'bass', 0.9, bass, 1.4))
      else play([0, 1.5, 2, 3.5], 'bass', (at, b) => put(at, 'bass', b % 1 ? 0.7 : 1, b === 3.5 ? fifth : bass, b % 1 ? 0.45 : 1.2))
    }
    const chordOn = (list, gain, l) => play(list, 'keys', at => { for (const m of voices) put(at, 'keys', gain, m, l) })
    if (six) play([0, 1, 2, 3, 4, 5], 'keys', (at, b) => put(at, 'keys', b % 3 ? 0.65 : 0.9, voices[[0, 1, 2, 1, 2, 1][b] % voices.length], 1.6))
    else if (meter === 3) chordOn([1, 2], 0.65, 0.7)
    else if (style === 'march') chordOn([1, 3], 0.7, 0.5)
    else if (style === 'soft') play([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 'keys', (at, b) => put(at, 'keys', b % 2 ? 0.6 : 0.9, voices[[0, 1, 2, 1][b * 2 % 4] % voices.length], 1.5))
    else if (style === 'shuffle' || style === 'stomp') chordOn([swing, 1 + swing, 2 + swing, 3 + swing], 0.6, 0.35)
    else if (style === 'drive') chordOn([0, 0.75, 1.5, 2.5, 3], 0.65, 0.5)
    else { chordOn([0], 0.8, 1.3); chordOn([1.5, 2.5], 0.6, 0.5) }
  }
  if (lead) for (const n of song.melody ?? song.tune ?? chart.playable.map(b => ({ start: b.start, length: b.length, midi: b.cue.spot.midi }))) { let m = n.midi; while (m < 67) m += 12; put(n.start, 'bell', lead, m, n.length) }
  return { events: out.sort((a, b) => a.at - b.at), begin, end: end + 0.5 }
}

// The instruments

const noise = (n, seed) => { const r = random(seed); return Float32Array.from({ length: n }, () => r() * 2 - 1) }
/** One sound. `sec`: how long it is held. Everything is made at the rate of the sound card. */
export function voiceOf(kind, midi, sec, sr) {
  const T = 2 * Math.PI / sr, make = (len, f) => { const n = Math.floor(len * sr), out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = f(i / sr, i); const fade = Math.min(n, Math.floor(0.01 * sr)); for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade; return out }
  if (kind === 'kick') { let ph = 0; const x = noise(2000, 3); return make(0.24, (t, i) => { ph += T * (52 + 130 * Math.exp(-t * 38)); return 0.95 * Math.sin(ph) * Math.exp(-t * 13) * Math.min(1, i / 20) + (x[i] ?? 0) * 0.35 * Math.exp(-t * 500) }) }
  if (kind === 'snare') { const x = noise(Math.floor(0.22 * sr), 11), hp = Biquad.bandpass(3200, 0.45, sr); return make(0.21, (t, i) => 0.8 * hp.run(x[i]) * Math.exp(-t * 24) + 0.22 * Math.sin(2 * Math.PI * 196 * t) * Math.exp(-t * 32)) }
  if (kind === 'hat' || kind === 'shaker' || kind === 'crash') {
    const len = { hat: 0.07, shaker: 0.11, crash: 1.6 }[kind], x = noise(Math.floor(len * sr) + 2, kind.length * 7), f = [Biquad.bandpass(kind === 'shaker' ? 6500 : 8500, 0.7, sr), Biquad.bandpass(kind === 'crash' ? 5200 : 9500, 0.5, sr)]
    return make(len, (t, i) => (0.6 * f[0].run(x[i]) + 0.5 * f[1].run(x[i])) * (kind === 'hat' ? Math.exp(-t * 75) : kind === 'shaker' ? Math.min(1, t / 0.022) * Math.exp(-Math.max(0, t - 0.022) * 42) : Math.min(1, t / 0.004) * Math.exp(-t * 3.4)))
  }
  const w = T * hzOf(midi), ends = t => t < sec ? 1 : Math.exp(-(t - sec) * 26)
  if (kind === 'bass') return make(sec + 0.16, (t, i) => { const p = w * i; return (Math.sin(p) * 0.62 + 0.42 * Math.sin(2 * p) * Math.exp(-t * 3) + 0.22 * Math.sin(3 * p) * Math.exp(-t * 5) + 0.1 * Math.sin(4 * p) * Math.exp(-t * 8)) * Math.min(1, t / 0.006) * Math.exp(-t * 1.5) * ends(t) })
  // A tine struck by a soft hammer: the bell in it is gone after a moment.
  if (kind === 'keys') return make(Math.min(2.6, sec + 0.35), (t, i) => { const p = w * i; return 0.5 * Math.sin(p + 0.9 * Math.exp(-t * 5) * Math.sin(p) + 0.32 * Math.exp(-t * 16) * Math.sin(7 * p)) * Math.min(1, t / 0.004) * Math.exp(-t * 2.3) * (t < sec ? 1 : Math.exp(-(t - sec) * 9)) })
  if (kind === 'pad') return make(sec + 0.35, (t, i) => { let v = 0; for (const [d, g] of [[1.0025, 0.5], [0.9975, 0.5]]) for (let h = 1; h <= 5; h++) v += g * Math.sin(w * d * h * i + h * d * 9) * h ** -1.7; return 0.42 * v * Math.min(1, t / 0.14) * (t < sec ? 1 : Math.exp(-(t - sec) * 11)) })
  if (kind === 'bell') return make(Math.min(2, sec + 0.6), (t, i) => { const p = w * i; return 0.55 * (Math.sin(p) + 0.35 * Math.sin(4 * p) * Math.exp(-t * 9) + 0.12 * Math.sin(10 * p) * Math.exp(-t * 22)) * Math.min(1, t / 0.003) * Math.exp(-t * 3) })
}
const MIX = { kick: 0.62, snare: 0.42, hat: 0.3, shaker: 0.42, crash: 0.36, bass: 0.36, keys: 0.17, pad: 0.12, bell: 0.2 }

/** Plays the arrangement into one long piece of sound, a few bars at a time; `rest` gives other things their turn in between. */
export function* record(plan, spb, sr) {
  const out = new Float32Array(Math.ceil(((plan.end - plan.begin) * spb + 1.6) * sr)), made = new Map()
  let n = 0
  for (const e of plan.events) {
    const sec = Math.round(e.len * spb * 50) / 50, key = `${e.kind} ${e.midi} ${sec}`
    if (!made.has(key)) made.set(key, voiceOf(e.kind, e.midi, sec, sr))
    const x = made.get(key), g = e.gain * MIX[e.kind], from = Math.max(0, Math.round((e.at - plan.begin) * spb * sr))
    for (let i = 0, p = from; i < x.length && p < out.length; i++, p++) out[p] += x[i] * g
    if (++n % 24 === 0) yield
  }
  return out
}
