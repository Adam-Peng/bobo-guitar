// Everything Bobo can say, in one place, so that each line can be recorded ahead of time. Port of Lines in Audio/Voice.swift.
import { store, tr } from './store.js'
import { LESSONS } from './course.js'
import { CHORDS, noteCue, chordCue } from './music.js'

export const FINGERS = () => [tr('空弦', 'open string'), tr('食指', 'finger 1'), tr('中指', 'finger 2'), tr('无名指', 'finger 3'), tr('小指', 'finger 4')]
export const fingerName = f => FINGERS()[f]
const capital = s => s[0].toUpperCase() + s.slice(1)

export function describe(cue) {
  if (cue.spot) {
    const s = cue.spot
    return s.fret === 0 ? tr(`弹第 ${s.string} 弦，不用按`, `Play string ${s.string}, no fingers`)
      : tr(`${fingerName(s.finger)}按第 ${s.string} 弦第 ${s.fret} 品`, `${capital(fingerName(s.finger))} on string ${s.string}, fret ${s.fret}`)
  }
  if (cue.pair) {
    const say = s => s.fret === 0 ? tr(`第 ${s.string} 弦空弦`, `open string ${s.string}`) : tr(`${fingerName(s.finger)}按第 ${s.string} 弦 ${s.fret} 品`, `${fingerName(s.finger)} on string ${s.string}`)
    return tr(`一起拨：${cue.spots.map(say).join('，')}`, `Together: ${cue.spots.map(say).join(' + ')}`)
  }
  if (cue.chord) {
    const c = cue.chord, top = Math.max(...c.spots.map(s => s.string))
    return c.fretted.length ? tr(`${c.label} 和弦：按好，再扫 1 到 ${top} 弦`, `${c.label} chord: press, then strum strings 1 to ${top}`)
      : tr(`${c.label} 和弦：不用按，扫 1 到 ${top} 弦`, `${c.label} chord: no fingers, strum strings 1 to ${top}`)
  }
  return tr('休息', 'Rest')
}

export const TUNING = ['我们先把吉他调准。从最粗的六弦开始，拨一下。', "Let's tune your guitar. Start with the thickest string, and pluck it."]
/** For one, two and three stars. */
export const PRAISE = [['弹完啦！多练一次会更棒。', 'You finished! One more go will make it even better.'], ['真好听！', 'That sounded lovely!'], ['太棒了，小吉他手！', 'Amazing, little guitarist!']]
export const whereIs = f => [`${f}号手指在哪里？`, `Where is finger ${f}?`]

/** Every line in the current language, with the kind of moment it belongs to. */
export function allLines() {
  const out = []
  for (const s of LESSONS.flatMap(l => l.stages)) {
    if (s.kind === 'talk') for (const p of s.pages) out.push(['talk', tr(p.text)])
    if (s.kind === 'fingers') for (const f of [1, 2, 3, 4]) out.push(['ask', tr(whereIs(f))])
    if (s.kind === 'tune') out.push(['talk', tr(TUNING)])
    if (s.kind === 'meet') out.push(['show', describe(noteCue(s.spot))])
    if (s.kind === 'meetChord') out.push(['show', describe(chordCue(CHORDS[s.chord]))])
  }
  for (const p of PRAISE) out.push(['praise', tr(p)])
  const seen = new Set()
  return out.filter(([, t]) => !seen.has(t) && seen.add(t)).map(([kind, text]) => ({ kind, text, file: fileOf(text, store.language), language: store.language }))
}

/** The recording of a line is named after its words, so a changed line can never play an old recording. */
export function fileOf(text, language) {
  let h = 0xcbf29ce484222325n
  for (const c of unescape(encodeURIComponent(text))) h = (h ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n & 0xffffffffffffffffn
  return `${language}-${h.toString(16)}`
}
