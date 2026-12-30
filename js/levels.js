// Every song in four levels, worked out here from its tune and its chords, so that a new song has them all at once.
//   Beginner       the most important notes of the tune (or the tune itself, where that is plain already)
//   Intermediate   the whole tune
//   Advanced       the tune with a bass: now and then two strings at once
//   Pro            tune, bass and broken chords in between: one guitar sounds like two
// A tune that is plain already starts whole, so its second level brings the first bass notes.
import { Chart, CHORDS, OPEN, spot, noteCue, chordCue, pairCue } from './music.js'
import { harmony, tonesOf } from './band.js'
import { SONGS } from './songs.js'
import { store } from './store.js'

export const LEVELS = [['入门', 'Beginner'], ['中级', 'Intermediate'], ['高级', 'Advanced'], ['专业', 'Pro']]
export const LEVEL_COLORS = ['#3DB46D', '#2F9BD8', '#7A5BD0', '#E2527A']
const near = (a, b) => Math.abs(a - b) < 0.02

/** The notes that carry the tune: never two within `gap` beats, and of all such choices the one with the most weight. */
function thin(notes, gap, { meter, first }) {
  const half = meter === 6 ? 3 : meter === 4 ? 2 : meter
  const weight = n => { const at = ((n.start - first) % meter + meter) % meter; return (near(at, 0) || near(at, meter) ? 4 : near(at % half, 0) ? 3 : near(at % 1, 0) && meter !== 6 ? 2 : 0.6) + Math.min(2, n.length) * 0.8 }
  const best = []          // best[i]: {sum, last} of the notes up to i
  notes.forEach((n, i) => {
    let j = i - 1; while (j >= 0 && n.start - notes[j].start < gap - 0.02) j--
    const take = weight(n) + (j >= 0 ? best[j].sum : 0), skip = i ? best[i - 1].sum : -1
    best.push(take >= skip ? { sum: take, from: j, take: true } : { sum: skip, take: false })
  })
  const kept = []
  for (let i = notes.length - 1; i >= 0;) if (best[i].take) { kept.unshift(notes[i]); i = best[i].from } else i--
  // A note sounds on over the ones left out, but not into a rest.
  return kept.map((n, k) => { let end = n.start + n.length; for (const m of notes) if (m.start > n.start && m.start < (kept[k + 1]?.start ?? Infinity) - 0.01 && m.start <= end + 0.02) end = Math.max(end, m.start + m.length); return { ...n, length: Math.min(end, kept[k + 1]?.start ?? end) - n.start } })
}

const EFFORT = [0, 1.2, 1, 1.6]
/** Two spots that one hand can hold together. Fingers sharing a fret stand side by side, as in E minor. */
function together(low, high) {
  if (low.string <= high.string) return null
  if (low.fret && low.fret === high.fret) return high.fret < 4 ? [low, { ...high, finger: high.finger + 1 }] : null
  return low.fret && high.fret && Math.abs(low.fret - high.fret) > 2 ? null : [low, high]
}
/** The second voice for a tune note: a bass below it, or for a tune down on the thick strings an open sound above. `turn`: the other half of the bar, which likes the fifth. */
function partner(name, s, turn) {
  const { root, tones } = tonesOf(name), low = !s || s.midi > 52, out = []
  for (const string of low ? [6, 5, 4] : [3, 2, 1]) for (let fret = 0; fret <= (low ? 3 : 1); fret++) {
    const midi = OPEN[string] + fret, k = tones.indexOf(midi % 12)
    if (k < 0 || s && (low ? midi > s.midi - 3 : midi < s.midi + 3)) continue
    const p = spot(string, fret), hand = s ? low ? together(p, s) : together(s, p) : [p]
    if (!hand) continue
    // One, two octaves apart, or an octave and a fifth, two notes melt into one: hard to tell apart for a listener as for the app.
    const melt = s && Math.abs(midi - s.midi) % 12 === 0 ? 7 : s && [19, 31].includes(Math.abs(midi - s.midi)) ? 5 : 0
    out.push({ hand, cost: (low ? [turn ? 1.2 : 0, 3.4, turn ? 0 : 2, 4][k] : [0.5, 0, 0.5, 1][k]) + EFFORT[fret] + (s?.fret && fret ? 0.8 : 0) + melt, root })
  }
  return out.sort((a, b) => a.cost - b.cost)[0]?.hand ?? null
}

/** A bass under the tune, `every` so many beats; with `fill`, broken chords in every gap of that length. */
function dress(song, notes, { every, alone = true, fill = 0 }) {
  const { meter, pickup, chart } = song, first = pickup % meter, chords = harmony(song), at = t => chords.find(c => t >= c.start - 0.01 && t < c.start + c.length - 0.01), end = chart.length
  const cues = new Map(notes.map(n => [Math.round(n.start * 48), { start: n.start, length: n.length, spot: n.spot, cue: noteCue(n.spot) }])), key = t => Math.round(t * 48)
  const lastBar = end - meter - 0.01, busy = (t, room) => notes.some(n => Math.abs(n.start - t) < room - 0.02 && !near(n.start, t))
  for (let t = first, i = 0; t < end - 0.01; t += every, i++) {
    const c = at(t), here = cues.get(key(t)); if (!c) continue
    const turn = !near(t, c.start) && i % Math.round(meter / every) !== 0
    if (here) { const hand = partner(c.name, here.spot, turn); if (hand) here.cue = pairCue(...hand); continue }
    if (!alone || busy(t, 0.5) || t > lastBar + 0.02 && !near(t, first)) continue
    const hand = partner(c.name, null, turn); if (hand) cues.set(key(t), { start: t, length: Math.min(every, end - t), cue: noteCue(hand[0]), low: true })
  }
  if (fill) {
    let last = null
    for (let t = first; t < lastBar; t += fill) {
      if (cues.has(key(t)) || busy(t, fill)) continue
      const c = at(t), tune = notes.filter(n => n.start < t && n.start + n.length > t - 0.01).at(-1), before = [...cues.values()].filter(q => q.start < t).sort((a, b) => b.start - a.start)[0]
      if (!c) continue
      const { tones } = tonesOf(c.name), mine = [], taken = new Set([tune?.spot.string, ...(before?.cue.spots ?? []).map(s => s.string)])
      for (const string of [4, 3, 2, 1]) for (let fret = 0; fret <= 3; fret++) {
        const midi = OPEN[string] + fret
        if (!tones.includes(midi % 12) || taken.has(string) || tune && tune.midi > 55 && midi > tune.midi) continue
        mine.push({ s: spot(string, fret), cost: EFFORT[fret] * 1.4 + (midi === last ? 1.5 : 0) + (before?.cue.spots.some(s => s.midi === midi) ? 2 : 0) + (string === 4 ? 0.6 : string === 1 ? 0.5 : 0) })
      }
      const s = mine.sort((a, b) => a.cost - b.cost)[0]?.s
      if (s) { last = s.midi; cues.set(key(t), { start: t, length: fill, cue: noteCue(s), low: true }) }
    }
  }
  const list = [...cues.values()].sort((a, b) => a.start - b.start)
  return Chart.of(list.map((q, i) => ({ start: q.start, length: Math.max(0.25, Math.min(q.length, (list[i + 1]?.start ?? end) - q.start)), cue: q.cue, ...(q.low && { low: true }) })), end)
}
const plain = (song, notes) => Chart.of(notes.map(n => ({ start: n.start, length: n.length, cue: noteCue(n.spot) })), song.chart.length)

const MINI = { em: 'miniEm', g: 'miniG', c: 'miniC', d: 'miniD', g7: 'miniG7' }, BIG = Object.fromEntries(Object.entries(MINI).map(([a, b]) => [b, a]))
/** Songs made of chords: first three strings and one strum for each half, at the end all six and a rhythm. */
function strums(song) {
  const { meter, chart } = song, of = (list, big) => Chart.of(list.map(b => { const id = b.cue.chord.id; return { ...b, cue: chordCue(CHORDS[big ? BIG[id] ?? id : MINI[id] ?? id]) } }), chart.length), given = chart.playable
  const slow = [], quick = [], steady = given.flatMap(b => b.length === 2 ? [0, 1].map(k => ({ start: b.start + k, length: 1, cue: b.cue })) : [b])
  for (const b of given) { const last = slow.at(-1), i = b.start % meter; if (last && last.cue.chord === b.cue.chord && i > 0.01 && last.start >= b.start - i - 0.01) last.length = b.start + b.length - last.start; else slow.push({ ...b }) }
  // The rhythm of many pop songs: long, long, short. Never two strums within one beat: a chord needs that long to be heard whole.
  for (const b of given) { const last = quick.at(-1); if (last && last.cue.chord === b.cue.chord && b.start % meter > 0.01 && b.start + b.length <= chart.length - 0.01) last.length += b.length; else quick.push({ ...b }) }
  const beat = (length, last) => last ? [length] : meter === 6 ? length >= 6 ? [3, 1.5, 1.5] : [length] : length === 4 ? [1.5, 1.5, 1] : length === 3 ? [1.5, 1.5] : length === 2 ? [1, 1] : [length]
  quick.splice(0, Infinity, ...quick.flatMap((b, i) => { let t = b.start; return beat(b.length, i === quick.length - 1).map(length => { const x = { ...b, start: t, length }; t += length; return x }) }))
  return [of(slow), of(BIG[given[0].cue.chord.id] ? given : steady), of(given, true), of(quick, true)]
}

const made = new Map()
/** The next level worth playing: the first one without two stars. */
export const nextLevel = song => { const all = levelsOf(song); return all.find(v => store.songStars(v.id) < 2) ?? all[3] }
/** The four levels of a song. One of them is the song as it is in the book, and keeps its name and its stars. */
export function levelsOf(song) {
  const base = song.base ?? song
  if (made.has(base)) return made.get(base)
  const { meter, pickup, bpm, chart } = base, first = pickup % meter
  let charts, own, all = []
  if (base.usesChords) { charts = strums(base); own = given => given.playable.length === chart.playable.length && given.playable.every((b, i) => b.cue.chord.id === chart.playable[i].cue.chord.id) }
  else {
    all = chart.playable.map(b => ({ start: b.start, length: b.length, midi: b.cue.spot.midi, spot: b.cue.spot })); const bar = { meter, first }
    const easy = thin(all, meter === 6 ? 3 : bpm > 132 ? 2 : 1, bar), whole = base.mine ? thin(all, bpm > 150 ? 1 : bpm > 72 ? 0.5 : 0.25, bar) : all, half = meter === 6 ? 3 : meter === 3 ? 3 : 2, flow = { every: half, fill: meter === 6 ? 1 : 0.5 }
    const simple = easy.length > all.length * 0.86, tune = whole.length === all.length ? chart : plain(base, whole)
    charts = simple ? [tune, dress(base, all, { every: meter, alone: false }), dress(base, all, { every: half }), dress(base, all, flow)] : [plain(base, easy), tune, dress(base, all, { every: half }), dress(base, all, flow)]
    own = given => given === chart
  }
  const tune = base.tune ?? chart.playable.map(b => ({ start: b.start, length: b.length, midi: b.cue.spot.midi }))
  const about = c => base.usesChords ? (c.playable.some(b => b.cue.spots.length > 3) ? ['大和弦', 'Big chords'] : ['三根弦的小和弦', 'Small chords']) : c.playable.some(b => b.low && !b.cue.pair) && c.playable.length > all.length * 1.25 ? ['旋律 + 低音 + 分解和弦', 'Tune, bass and chords'] : c.playable.some(b => b.cue.pair) ? ['旋律 + 低音', 'Tune and bass'] : c.playable.length < all.length ? ['旋律里最重要的音', 'The main notes'] : ['完整的旋律', 'The whole tune']
  const list = charts.map((c, i) => own(c) ? Object.assign(base, { grade: i + 1, about: about(c) }) : { ...base, base, grade: i + 1, id: `${base.id}.${i + 1}`, chart: c, melody: tune, about: about(c) })
  made.set(base, list)
  return list
}
const mine = new Map()
/** The songs the family has added, newest first. One that cannot be read is left out, not a reason to stop. */
export function ownSongs() {
  const out = []
  for (const [id, s] of Object.entries(store.saved.songs ?? {})) {
    if (!s) continue
    if (!mine.has(id)) try { const name = s.part ? `${s.title} · ${s.part}` : s.title; mine.set(id, { ...s, id, name: s.title, title: [name, name], from: s.by ? [s.by, s.by] : ['我加的歌', 'Added by you'], picture: 'mine', mine: true, usesChords: false, chart: new Chart(s.text), tune: null }) } catch { mine.set(id, null) }
    if (mine.get(id)) out.push(mine.get(id))
  }
  return out.sort((a, b) => a.name === b.name ? (a.part ?? 0) - (b.part ?? 0) : b.added - a.added)
}
/** A song by its name; "rain.3" is its third level. */
export function songOf(id) {
  const [, name, grade] = /^(.*?)(?:\.([1-4]))?$/.exec(id ?? ''), base = SONGS.find(s => s.id === name) ?? ownSongs().find(s => s.id === name)
  if (!base) return null
  const all = levelsOf(base)
  return grade ? all[grade - 1] : base
}
