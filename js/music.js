// Notes, fingers, chords and written music. Port of Core/Music.swift.
import { OPEN } from './ear.js'
export { OPEN }

export const LOWEST = 40, HIGHEST = 76

/** One place on the neck and the finger that belongs there: 0 open, 1 index, 2 middle, 3 ring, 4 pinky. */
export const spot = (string, fret, finger = Math.min(fret, 4)) => ({ string, fret, finger, midi: OPEN[string] + fret })
export const sameSpot = (a, b) => a === b || (!!a && !!b && a.string === b.string && a.fret === b.fret && a.finger === b.finger)

/** First-position fingering: one finger per fret, so finger number equals fret number. */
export function firstPosition(midi) {
  for (let s = 1; s <= 6; s++) { const f = midi - OPEN[s]; if (f >= 0 && f <= 4) return spot(s, f) }
  return null
}

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const SOLFEGE = ['do', 'do♯', 're', 're♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'ti']
export const letterOf = m => LETTERS[((m % 12) + 12) % 12]
export const solfegeOf = m => SOLFEGE[((m % 12) + 12) % 12]
export const octaveOf = m => Math.floor(m / 12) - 1

/** `frets` runs from string 6 down to string 1; -1 means "do not play". */
const chord = (id, label, frets, fingers) => {
  const spots = frets.map((f, i) => f < 0 ? null : spot(6 - i, f, fingers[i])).filter(Boolean)
  return { id, label, spots, fretted: spots.filter(s => s.fret > 0) }
}
export const CHORDS = Object.fromEntries([
  chord('miniEm', 'Em', [-1, -1, -1, 0, 0, 0], [0, 0, 0, 0, 0, 0]),
  chord('miniC', 'C', [-1, -1, -1, 0, 1, 0], [0, 0, 0, 0, 1, 0]),
  chord('miniG7', 'G7', [-1, -1, -1, 0, 0, 1], [0, 0, 0, 0, 0, 1]),
  chord('miniG', 'G', [-1, -1, -1, 0, 0, 3], [0, 0, 0, 0, 0, 3]),
  chord('miniD', 'D', [-1, -1, -1, 2, 3, 2], [0, 0, 0, 1, 3, 2]),
  chord('em', 'Em', [0, 2, 2, 0, 0, 0], [0, 2, 3, 0, 0, 0]),
  chord('am', 'Am', [-1, 0, 2, 2, 1, 0], [0, 0, 2, 3, 1, 0]),
  chord('c', 'C', [-1, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0]),
  chord('g', 'G', [3, 2, 0, 0, 0, 3], [2, 1, 0, 0, 0, 3]),
  chord('d', 'D', [-1, -1, 0, 2, 3, 2], [0, 0, 0, 1, 3, 2]),
  chord('g7', 'G7', [3, 2, 0, 0, 0, 1], [3, 2, 0, 0, 0, 1]),
].map(c => [c.id, c]))

/** What the player is asked to do at one moment: {spot} or {chord} or {} for a rest. */
export const noteCue = s => ({ spot: s, spots: [s] })
export const chordCue = c => ({ chord: c, spots: c.spots })
/** Two strings plucked at once, the thicker one first. For the ear it is a small chord. */
export const pairCue = (low, high) => { const spots = [low, high]; return { pair: true, spots, chord: { id: spots.map(s => s.midi).join('+'), label: '', pair: true, spots, fretted: spots.filter(s => s.fret > 0) } } }
const REST = { spots: [] }

export function midiOfName(s) {
  const n = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[s[0]], oct = Number(s[s.length - 1])
  if (n === undefined || Number.isNaN(oct)) return null
  return n + (s.includes('#') ? 1 : 0) - (s.slice(1).includes('b') ? 1 : 0) + 12 * (oct + 1)
}
const words = text => text.split(/[\s|]+/).filter(Boolean).map(w => { const [a, b] = w.split(':'); return [a, b ? Number(b) : 1] })

/** A line of music, written as text such as "E4 F4:2 r (miniC):2". */
export class Chart {
  constructor(text) {
    let t = 0
    this.beats = words(text).map(([w, length], id) => {
      let cue = REST
      if (w[0] === '(') { const c = CHORDS[w.slice(1, -1)]; if (!c) throw Error('Unknown chord ' + w); cue = chordCue(c) }
      else if (w !== 'r') { const m = midiOfName(w), s = m === null ? null : firstPosition(m); if (!s) throw Error('Unplayable note ' + w); cue = noteCue(s) }
      const beat = { id, start: t, length, cue }
      t += length
      return beat
    })
    this.length = t
    this.playable = this.beats.filter(b => b.cue.spots.length)
  }
  /** Music that is already worked out, as [{start, length, cue}] */
  static of(beats, length) { const c = Object.create(Chart.prototype); c.beats = c.playable = beats.map((b, id) => ({ ...b, id })); c.length = length; return c }
  /** The bars from beat `from` up to beat `to`, `times` over: for practising just the hard bit. */
  part(from, to, times = 1) {
    const some = this.beats.filter(b => b.start >= from - 0.01 && b.start < to - 0.01), c = Object.create(Chart.prototype)
    c.beats = []
    for (let k = 0; k < times; k++) for (const b of some) c.beats.push({ ...b, id: c.beats.length, start: b.start - from + k * (to - from) })
    c.length = times * (to - from)
    c.playable = c.beats.filter(b => b.cue.spots.length)
    return c
  }
}

/** A line the app plays along with, such as the tune over a chord song. Any pitch is allowed. */
export function tuneOf(text) {
  let t = 0
  const out = []
  for (const [w, length] of words(text)) { const midi = midiOfName(w); if (midi !== null) out.push({ start: t, length, midi }); t += length }
  return out
}
