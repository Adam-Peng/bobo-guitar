// "Add a song": a MIDI or MusicXML file of the family's own becomes a melody to play, right here in the browser.
// The file is read on this device only; nothing is sent anywhere. Out comes a small text record like those in songs.js,
// so an added song gets its four levels and its band in the same way as every other one.
import { firstPosition } from './music.js'

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const nameOf = m => NAMES[m % 12] + (Math.floor(m / 12) - 1), sum = l => l.reduce((a, b) => a + b, 0)

// Reading files. Both kinds become {title, bpm, meter, pickup, tracks: [{name, notes: [{start, length, midi}]}], chords: [{start, name}]} in quarter notes.

export function readMidi(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = p => String.fromCharCode(...bytes.subarray(p, p + 4))
  if (tag(0) !== 'MThd') throw Error('not midi')
  const count = v.getUint16(10), division = v.getUint16(12), perBeat = division & 0x8000 ? 480 : division || 480, out = { title: '', bpm: 0, meter: 0, tracks: [], chords: [] }, parts = new Map(), tempos = [], meters = []
  let p = 8 + v.getUint32(4)
  for (let t = 0; t < count && p + 8 <= bytes.length; t++) {
    const end = Math.min(bytes.length, p + 8 + v.getUint32(p + 4)); if (tag(p) !== 'MTrk') { p = end; t--; continue }
    p += 8
    let at = 0, status = 0, title = ''; const held = new Map(), mine = new Set()
    const number = () => { let n = 0, b; do { b = bytes[p++]; n = n << 7 | b & 0x7f } while (b & 0x80 && p < end); return n }
    const off = (key, when) => { const n = held.get(key); if (n) { n.length = when / perBeat - n.start; held.delete(key) } }
    while (p < end) {
      at += number()
      if (bytes[p] & 0x80) status = bytes[p++]
      if (status === 0xff) {
        const kind = bytes[p++], size = number(), data = bytes.subarray(p, p + size); p += size
        if (kind === 3 || kind === 4 && !title) title = decode(data)
        if (kind === 0x51 && size === 3) tempos.push([at / perBeat, 6e7 / (data[0] << 16 | data[1] << 8 | data[2])])
        if (kind === 0x58) meters.push([at / perBeat, data[0], 2 ** data[1]])
        status = 0; if (kind === 0x2f) break
      } else if (status === 0xf0 || status === 0xf7) { p += number(); status = 0 }
      else {
        const kind = status >> 4, channel = status & 15, a = bytes[p++], b = kind === 12 || kind === 13 ? 0 : bytes[p++], key = channel * 128 + a
        if (kind === 9 && b) {
          off(key, at)
          const id = t * 16 + channel; if (!parts.has(id)) parts.set(id, { name: '', drums: channel === 9, notes: [] }); mine.add(id)
          const n = { start: at / perBeat, length: 0, midi: a }; parts.get(id).notes.push(n); held.set(key, n)
        } else if (kind === 8 || kind === 9) off(key, at)
      }
    }
    for (const key of [...held.keys()]) off(key, at)
    for (const id of mine) parts.get(id).name = title
    if (!mine.size && title && !out.title) out.title = title
    p = end
  }
  out.tracks = [...parts.values()].filter(x => !x.drums && x.notes.length)
  if (!out.tracks.length) throw Error('no notes')
  const last = Math.max(...out.tracks.flatMap(t => t.notes.map(n => n.start))), longest = (list, value) => { let best = null, most = -1; const len = new Map(); list.forEach((x, i) => { const k = value(x), l = (list[i + 1]?.[0] ?? Math.max(last, x[0] + 1)) - x[0]; len.set(k, (len.get(k) || 0) + l); if (len.get(k) > most) { most = len.get(k); best = x } }); return best }
  out.bpm = longest(tempos, x => Math.round(x[1]))?.[1] ?? 100
  const m = longest(meters, x => x[1] + '/' + x[2]); out.meter = m ? [m[1], m[2]] : [4, 4]
  return out
}
const decode = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/\0/g, '').trim() } catch { return new TextDecoder('latin1').decode(b).replace(/\0/g, '').trim() } }

export function readXml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml'), all = (e, q) => [...e.querySelectorAll(q)], get = (e, q) => e.querySelector(q)?.textContent.trim() ?? '', kid = (e, name) => [...e.children].find(c => c.tagName === name)
  if (doc.querySelector('parsererror') || !doc.querySelector('score-partwise')) throw Error('not music')
  const out = { title: get(doc, 'work > work-title') || get(doc, 'movement-title') || (all(doc, 'credit').find(c => /title/.test(get(c, 'credit-type')))?.querySelector('credit-words')?.textContent.trim() ?? ''), bpm: 0, meter: [4, 4], tracks: [], chords: [], pickup: 0 }
  const by = all(doc, 'creator').map(c => c.textContent.trim()).filter(Boolean)[0]; if (by) out.by = by
  const names = new Map(all(doc, 'score-part').map(s => [s.id || s.getAttribute('id'), get(s, 'part-name')]))
  all(doc, 'score-partwise > part').forEach((part, index) => {
    const voices = new Map(); let base = 0, unit = 1, turn = 0, length = 4
    for (const bar of order(all(part, 'measure'))) {
      let t = 0, top = 0, last = 0
      for (const e of bar.children) {
        if (e.tagName === 'attributes') {
          if (get(e, 'divisions')) unit = Number(get(e, 'divisions')) || unit
          if (get(e, 'time > beats')) { const m = [sum(get(e, 'time > beats').split('+').map(Number)), Number(get(e, 'time > beat-type')) || 4]; length = m[0] * 4 / m[1]; if (!out.timed) { out.meter = m; out.timed = true } }
          if (e.querySelector('transpose')) turn = (Number(get(e, 'transpose > chromatic')) || 0) + 12 * (Number(get(e, 'transpose > octave-change')) || 0)
        }
        if (!out.bpm) { const s = e.tagName === 'sound' ? e : e.querySelector('sound[tempo]'), m = get(e, 'metronome > per-minute'); if (s?.getAttribute('tempo')) out.bpm = Number(s.getAttribute('tempo')); else if (parseFloat(m)) out.bpm = parseFloat(m) * ({ half: 2, eighth: 0.5 }[get(e, 'metronome > beat-unit')] ?? 1) * (e.querySelector('metronome > beat-unit-dot') ? 1.5 : 1) }
        if (e.tagName === 'backup') t -= Number(get(e, 'duration')) / unit
        if (e.tagName === 'forward') t += Number(get(e, 'duration')) / unit
        if (e.tagName === 'harmony' && !index) { const root = get(e, 'root > root-step'), kind = kid(e, 'kind')?.textContent.trim() ?? ''; if (root) out.chords.push({ start: base + t + Number(get(e, 'offset')) / unit, name: NAMES[(noteOf(root) + Number(get(e, 'root > root-alter')) + turn + 24) % 12] + (/^(minor|dim|half)/.test(kind) ? 'm' : '') + (/^(dominant|minor-seventh|half)/.test(kind) ? '7' : /^major-seventh/.test(kind) ? 'maj7' : '') }) }
        if (e.tagName === 'note' && !kid(e, 'grace')) {
          const len = Number(get(e, 'duration')) / unit, chord = kid(e, 'chord'), at = chord ? last : t, pitch = kid(e, 'pitch')
          if (pitch && !kid(e, 'cue')) {
            const midi = noteOf(get(pitch, 'step')) + Math.round(Number(get(pitch, 'alter'))) + 12 * (Number(get(pitch, 'octave')) + 1) + turn, key = (get(e, 'staff') || '1') + '.' + (get(e, 'voice') || '1')
            if (!voices.has(key)) voices.set(key, [])
            const list = voices.get(key), tied = [...e.children].some(c => c.tagName === 'tie' && c.getAttribute('type') === 'stop') && list.findLast(n => n.midi === midi && Math.abs(n.start + n.length - base - at) < 0.05)
            if (tied) tied.length += len; else list.push({ start: base + at, length: len, midi, ...(kid(e, 'lyric') && { sung: true }) })
          }
          if (!chord) { last = t; t += len }
        }
        top = Math.max(top, t)
      }
      if (!base && !index && top > 0.1 && top < length - 0.1) out.pickup = top
      base += top || length
    }
    const several = voices.size > 1; let n = 0
    for (const [key, notes] of [...voices].sort()) out.tracks.push({ name: (names.get(part.getAttribute('id')) || '') + (several ? ` ${++n}` : ''), notes: notes.sort((a, b) => a.start - b.start) })
  })
  if (!out.tracks.length) throw Error('no notes')
  out.bpm ||= 100
  return out
}
const noteOf = s => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[s] ?? 0
/** The bars in the order they are played: repeats and first and second endings written out once. */
function order(bars) {
  const out = []; let from = 0, pass = 1
  for (let i = 0, guard = 0; i < bars.length && guard < 2000; i++, guard++) {
    const bar = bars[i], ending = bar.querySelector('ending[type="start"]')?.getAttribute('number'), marks = [...bar.querySelectorAll('repeat')].map(r => r.getAttribute('direction'))
    if (marks.includes('forward') && from !== i) { from = i; pass = 1 }
    if (ending && !ending.split(/[ ,]+/).includes(String(pass))) { while (i < bars.length && !bars[i].querySelector('ending[type="stop"], ending[type="discontinue"]')) i++; continue }
    out.push(bar)
    if (marks.includes('backward')) { if (pass === 1) { pass = 2; i = from - 1 } else { pass = 1; from = i + 1 } }
  }
  return out
}

/** A .mxl file is a zip with the music inside. */
async function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = []
  let e = bytes.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw Error('not a zip')
  for (let p = v.getUint32(e + 16, true), n = v.getUint16(e + 10, true); n-- > 0 && v.getUint32(p, true) === 0x02014b50;) { const len = v.getUint16(p + 28, true); files.push({ name: decode(bytes.subarray(p + 46, p + 46 + len)), how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) }); p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true) }
  const f = files.find(f => /\.(musicxml|xml)$/i.test(f.name) && !/^META-INF|^__MACOSX/.test(f.name)); if (!f || f.full > 4e7) throw Error('no music inside')
  const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), data = bytes.subarray(from, from + f.size)
  if (!f.how) return data
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
}
export const textOf = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b)

/** Reads any of them; throws when it is something else. */
export async function read(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), sign = String.fromCharCode(...bytes.subarray(0, 4)), plain = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
  let music
  if (sign === 'MThd') music = readMidi(bytes)
  else if (sign === 'RIFF') { const i = bytes.findIndex((b, k) => b === 0x4d && bytes[k + 1] === 0x54 && bytes[k + 2] === 0x68 && bytes[k + 3] === 0x64); if (i < 0) throw Error('not midi'); music = readMidi(bytes.slice(i)) }
  else music = readXml(textOf(sign.startsWith('PK') ? await unzip(bytes) : bytes))
  // The name of the file mostly says more than a "Track 1" inside.
  if (!music.title || /^(untitled|track|score|music|midi|new|无标题)/i.test(music.title) || music.title.length > 60) music.title = plain
  return music
}

// From a track to a tune

/** One voice only: of notes that sound together the highest counts. */
export function skyline(notes) {
  const out = []
  for (const n of [...notes].sort((a, b) => a.start - b.start || b.midi - a.midi)) {
    const last = out.at(-1)
    if (last && n.start - last.start < 0.06) { if (n.midi > last.midi) last.midi = n.midi; last.length = Math.max(last.length, n.length); continue }
    if (last && n.midi < last.midi - 4 && n.start < last.start + last.length - 0.12) continue          // something underneath a long note
    if (last && last.start + last.length > n.start) last.length = n.start - last.start
    out.push({ ...n })
  }
  return out
}
/** How much a track looks like the one that is sung. */
export function songlike(track, whole) {
  const notes = track.notes, line = skyline(notes), n = line.length; if (n < 8) return -9
  const jumps = line.slice(1).map((x, i) => Math.abs(x.midi - line[i].midi)), mean = sum(line.map(x => x.midi)) / n, kinds = new Set(line.map(x => x.midi)).size, name = track.name.toLowerCase()
  let s = 0
  if (/vocal|voice|vox|melod|lead|sing|gesang|canto|chant|tune|soprano|旋律|主唱|人声|歌/.test(name)) s += 5
  if (/bass|drum|perc|pad|string|chord|comp|harm|back|choir|bvox|organ|arp|rhythm|贝斯|和弦|伴奏/.test(name)) s -= 3
  s += 3 * (n / notes.length)                                                      // one note at a time
  s += mean > 50 && mean < 82 ? 1.5 : -2; s -= whole / n > 3 || sum(line.map(x => x.length)) / n > 2.2 ? 2.5 : 0          // long still notes are the strings
  s -= sum(jumps) / jumps.length > 5 ? 2 : 0                                         // a voice moves in steps
  s += Math.min(kinds, 10) * 0.12 + Math.min(1, sum(line.map(x => x.length)) / whole) * 1.5 - (jumps.filter(j => !j).length > n * 0.7 ? 2 : 0)
  if (notes.some(x => x.sung)) s += 6
  return s
}
export const ranked = music => { const whole = Math.max(...music.tracks.flatMap(t => t.notes.map(n => n.start + n.length))); return music.tracks.map(t => ({ ...t, score: songlike(t, whole) })).filter(t => t.score > -9).sort((a, b) => b.score - a.score) }

const PROFILE = { major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] }
/** The key as the pitch class of its major scale: C major and A minor are both 0. */
function keyOf(notes) {
  const w = Array(12).fill(0); for (const n of notes) w[n.midi % 12] += Math.min(n.length, 2)
  const mean = sum(w) / 12; let best = -Infinity, key = 0
  for (let r = 0; r < 12; r++) for (const [kind, p] of Object.entries(PROFILE)) { const pm = sum(p) / 12; let c = 0, d = 0; for (let i = 0; i < 12; i++) { c += (w[(r + i) % 12] - mean) * (p[i] - pm); d += (p[i] - pm) ** 2 } c /= Math.sqrt(d); if (c > best) { best = c; key = kind === 'major' ? r : (r + 3) % 12 } }
  return key
}
/** Higher or lower so that it lies well under a child's hand: first position, many open strings, few sharps. */
function place(notes, key) {
  let best = null
  for (let d = -36; d <= 36; d++) {
    let cost = 0
    for (const n of notes) { const m = n.midi + d; cost += m < 43 ? 6 + (43 - m) * 0.5 : m > 68 ? 6 + (m - 68) * 0.5 : [0, 0.5, 0.45, 0.6, 1.4][firstPosition(m).fret] + (m < 50 ? 0.35 : 0) }
    const k = ((key + d) % 12 + 12) % 12; cost = cost / notes.length + ({ 0: 0, 7: 0, 2: 0.12, 5: 0.15, 9: 0.2, 4: 0.25 }[k] ?? 0.5)
    if (!best || cost < best.cost - 1e-9) best = { d, cost, key: k }
  }
  return best
}
/** A note out of reach goes an octave up or down. */
const fold = m => { while (m > 68) m -= 12; while (m < 40) m += 12; return m }

/** The chords of a bar, from everything that sounds in it. */
function chordsOf(all, begin, beats, each, key) {
  const scale = [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [4, '']].map(([d, q]) => [(key + d) % 12, q]), out = []
  let last = null
  for (let t = begin; t < begin + beats - 0.01; t += each) {
    const w = Array(12).fill(0); let low = null
    for (const n of all) { const o = Math.min(n.start + n.length, t + each) - Math.max(n.start, t); if (o > 0.05) { w[n.midi % 12] += o * (n.start <= t + 0.1 ? 1.4 : 1); if (o > 0.4 && (low === null || n.midi < low)) low = n.midi } }
    let best = null; const total = sum(w)
    if (total) for (const [r, q] of scale) { const third = (r + (q ? 3 : 4)) % 12, s = w[r] + w[third] * 1.05 + w[(r + 7) % 12] * 0.8 - 0.5 * (total - w[r] - w[third] - w[(r + 7) % 12]) + (low !== null && low % 12 === r ? 0.35 * total : 0) + (last === r + q ? 0.05 * total : 0); if (!best || s > best.s) best = { s, name: NAMES[r] + q, id: r + q } }
    last = best?.id ?? last; out.push(best?.name ?? out.at(-1) ?? NAMES[key])
  }
  return out
}

/** The finished records: the tune of `track` in reach of small hands, with its chords, in parts of a comfortable length. */
export function songsFrom(music, track, { title = music.title } = {}) {
  let [top, under] = music.meter, scale = 1, bpm = music.bpm, meter = top === 3 || top === 6 && under === 4 ? 3 : 4
  // Everything counts in beats; six eighths count each eighth, as in "Greensleeves".
  if (under === 8 && top % 3 === 0) { scale = 2; meter = 6 } else if (under === 2 && top === 3) scale = 0.5
  else if (bpm > 168) scale = 0.5; else if (bpm < 56) scale = 2          // counted twice too fast, or too slow
  bpm = Math.round(Math.min(meter === 6 ? 210 : 168, Math.max(meter === 6 ? 90 : 50, bpm * scale)))
  const inBeats = n => ({ start: n.start * scale, length: n.length * scale, midi: n.midi, end: 0 }), line = skyline(track.notes).map(inBeats), everything = music.tracks.flatMap(t => t.notes).map(inBeats)
  const grid = meter === 6 ? 0.5 : 0.25, snap = x => Math.round(x / grid) * grid, shift = ((music.pickup ?? 0) * scale) % meter, bar = t => Math.floor((t - shift) / meter + 0.001)
  // On the grid, one note to a place; tiny gaps are only breathing.
  const notes = []
  for (const n of line) {
    const start = snap(n.start), last = notes.at(-1); if (n.length < 0.05) continue
    if (last && start <= last.start) { if (n.length > last.length * 1.5) { last.midi = n.midi; last.length = n.length } continue }
    notes.push({ start, end: Math.max(start + grid, snap(n.start + n.length)), midi: n.midi, length: n.length })
  }
  if (notes.length < 4) throw Error('no notes')
  notes.forEach((n, i) => { const next = notes[i + 1]?.start ?? Infinity; n.end = Math.min(n.end, next); if (next - n.end <= (meter === 6 ? 1 : 0.5)) n.end = next })
  const key = keyOf(everything), put = place(notes, key), out = [], seen = []
  notes.forEach(n => { n.midi = fold(n.midi + put.d) })
  for (const some of partsOf(notes, meter, bar)) {
    // The same again, such as the second chorus, is not worth a second place in the book.
    const sign = some.map(n => `${n.start - some[0].start} ${n.midi}`), same = seen.some(o => sign.filter(x => o.has(x)).length > 0.85 * Math.max(sign.length, o.size)); if (same) continue
    seen.push(new Set(sign)); out.push(record(some))
  }
  const list = out.slice(0, 8)
  return list.map((r, i) => ({ title, ...(list.length > 1 && { part: i + 1 }), ...(music.by && { by: music.by.slice(0, 60) }), ...r }))

  function record(some) {
    // Bars in which nothing is played are left out, all but one.
    const first = bar(some[0].start), lastBar = bar(some.at(-1).end - 0.01), used = new Set(some.flatMap(n => { const l = []; for (let b = bar(n.start); b <= bar(n.end - 0.01); b++) l.push(b); return l })), keep = new Map(); let k = 0, empty = 0
    for (let b = first; b <= lastBar; b++) { empty = used.has(b) ? 0 : empty + 1; if (empty < 2) keep.set(b, k++) }
    const all = some.map(n => { const b = bar(n.start), start = n.start - shift - b * meter + keep.get(b) * meter; return { start, end: start + n.end - n.start, midi: n.midi } })
    all.forEach((n, i) => { n.end = Math.min(n.end, all[i + 1]?.start ?? k * meter) })
    // When the first bar begins with a rest, only what is played of it counts, as a pickup.
    const lead = all[0].start, pickup = lead >= meter / 4 - 0.01 ? meter - lead : 0, begin = pickup ? lead : 0, total = k * meter, words = []; let t = begin
    const len = l => Math.abs(l - 1) < 0.01 ? '' : ':' + String(Math.round(l * 1000) / 1000).replace(/^0/, ''), say = (w, l) => { if (l > 0.01) words.push(w + len(l)) }
    for (const n of all) { say('r', n.start - t); say(nameOf(n.midi), n.end - n.start); t = n.end }
    say('r', total - t)
    // The chords: written ones first, else heard out of everything that sounds
    const half = meter === 3 ? 3 : meter / 2, bars = [], wide = everything.map(n => ({ ...n, midi: n.midi + put.d + 48 }))
    for (const [b, at] of keep) if (at || !pickup) {
      const from = b * meter + shift, list = !music.chords.length ? chordsOf(wide, from, meter, half, put.key)
        : Array.from({ length: meter / half }, (_, i) => { const c = music.chords.filter(c => c.start * scale <= from + i * half + 0.26).at(-1); return c ? move(c.name, put.d) : NAMES[put.key] })
      bars.push(list.every(x => x === list[0]) ? list[0] : list.join(' '))
    }
    const quick = all.slice(1).filter((n, i) => n.start - all[i].start < (meter === 6 ? 1.1 : 0.6)).length / all.length, pressed = all.filter(n => firstPosition(n.midi).fret).length / all.length
    return { bpm, meter, pickup, level: Math.max(1, Math.min(5, Math.round(1 + quick * 3 + pressed * 1.6))), text: words.join(' '), parts: [meter === 6 ? 'sway' : meter === 3 ? 'waltz' : bpm > 80 ? 'drive' : 'pop', bars.join(' | ')] }
  }
}
/** Cuts a long tune where it breathes: into parts of about sixteen bars, never in the middle of a line. */
function partsOf(notes, meter, bar) {
  const low = (meter === 4 ? 12 : 16) * meter, high = low * 2, out = []; let from = 0
  while (notes.at(-1).end - notes[from].start > high) {
    let best = -1, worth = -1
    for (let i = from + 1; i < notes.length; i++) {
      const long = notes[i].start - notes[from].start; if (long < low) continue; if (long > high) { if (best < 0) best = i; break }
      if (notes.at(-1).end - notes[i].start < low / 2) break
      // A rest is a good place, so is a long note, best of all after eight or sixteen bars.
      const gap = notes[i].start - notes[i - 1].end, held = notes[i].start - notes[i - 1].start, bars = Math.round((notes[i].start - notes[from].start) / meter), w = Math.min(gap, meter) * 1.5 + Math.min(held, meter) * 0.5 + (bars % 8 === 0 ? 1.5 : bars % 4 === 0 ? 0.8 : 0) - Math.abs(long - 16 * meter) / (16 * meter)
      if (w > worth) { worth = w; best = i }
    }
    if (best < 0) break
    out.push(notes.slice(from, best)); from = best
  }
  out.push(notes.slice(from))
  return out.filter(p => p.length >= 4)
}
const move = (name, d) => { const [, r, q] = /^([A-G]#?)(.*)$/.exec(name); return NAMES[((NAMES.indexOf(r) + d) % 12 + 12) % 12] + q }
