// The listening itself, away from the drawing, so neither can hold up the other.
import { GuitarEar } from './ear.js'
import { ClickFinder } from './echo.js'
import { StringMeter } from './tuning.js'
import { Signals } from './signals.js'

let ear = null, clicks = null, rate = 48000, seq = 0, base = 0, processed = 0, wanted = null, plan = null, roll = false, strict = true
let signals = null, talking = false, band = false, told = null
let level = 0, pitch = 0, clarity = 0, steps = 0, meter = null, tuning = null, still = 0, looks = 0          // how many samples in a row were exactly nothing

function start(sampleRate) {
  rate = sampleRate; processed = still = 0
  ear = new GuitarEar(rate)
  ear.decomposer.warmUp()
  ear.strict = strict
  if (plan) ear.follow(plan, roll); else ear.setExpect(wanted)
  ear.withBand(band)
  clicks = new ClickFinder(rate)
  meter = new StringMeter(ear.sampleRate)
  signals = new Signals(ear, s => {
    // The string that turned the page rings on; it is not the first note of what comes next.
    if (s.string) ear.ringing.set(Math.round(s.string), ear.total + 2 * ear.sampleRate)
    if (s.strum) ear.strummed = ear.total
    postMessage({ signal: { ...s, at: base + s.at } })
  })
  signals.talking = talking
  ear.onEvent = e => postMessage({ heard: e.heard, at: base + e.time, id: e.id, seq })
  ear.onPitch = (p, c) => { pitch = p; clarity = c }
  ear.onLevel = l => { level = Math.max(l, level * 0.8); if (++steps % 4 === 0) postMessage({ level, pitch, clarity, ...(tuning && { tuned: tuning, reading: meter.read(ear.recent(8192, ear.total), tuning), loud: ear.levels[ear.levels.length - 1] }) }) }
}
function sound({ data: { frame, data, own } }) {
  if (!ear) return
  ear.base = base = (frame - processed) / rate          // the ear counts what it heard; the audio clock also counts gaps
  processed += data.length
  // A real microphone always hisses a little. Four seconds of exactly nothing: it is switched off somewhere outside this page.
  const before = still
  still = data.some(x => x !== 0) ? 0 : still + data.length
  if (before <= 4 * rate !== still <= 4 * rate) postMessage({ dead: still > 4 * rate })
  clicks.feed(frame / rate, data)
  ear.process(data, own)
  // With a band the music itself tells how late the loudspeaker is heard.
  if (band && ++looks % 90 === 0) { const d = ear.canceller.delay(); if (d !== null && told !== null && Math.abs(d - told) < 0.004) postMessage({ delay: d }); told = d }
}
onmessage = ({ data: m }) => {
  if (m.start) start(m.start)
  if (m.port) m.port.onmessage = sound
  if ('strict' in m) { strict = m.strict; if (ear) ear.strict = strict }
  if ('band' in m) { band = m.band; told = null; ear?.withBand(band) }
  if (m.flush) ear?.flush()
  if ('talking' in m) { talking = m.talking; if (signals) signals.talking = talking }          // Bobo speaks through the loudspeaker
  if ('tune' in m) tuning = m.tune          // the string to measure, as a midi number
  if ('expect' in m) { seq = m.seq; wanted = m.expect; plan = m.plan ?? null; roll = !!m.roll; ear?.follow(plan, roll); ear?.setExpect(wanted) }
  if (m.clicks) clicks?.expect(m.clicks, delay => postMessage({ delay }))
}
