// Walks through the stages of one lesson and ends with stars. Port of Views/LessonView.swift.
import { chapterOf } from './course.js'
import { findSong } from './songs.js'
import { Chart, CHORDS, noteCue, chordCue, letterOf, solfegeOf, octaveOf } from './music.js'
import { INK, FINGER, h, view, button, round, badge, canvas, icon, timers, alpha, px } from './ui.js'
import { bobo, scenery, confetti, drawBobo, drawGuitar, drawHand, oval, box, grad, write } from './art.js'
import { skin } from './art.js'
import { Neck } from './neck.js'
import { PlayStage, AUTO } from './stage.js'
import { store, tr } from './store.js'
import { describe, PRAISE } from './lines.js'
import { hub } from './audio.js'
import { voice } from './voice.js'
import { remote } from './remote.js'
import { fingerGame, balloonGame, echoGame, tuner } from './games.js'
import { unwrap } from './hats.js'
import { sparkle } from './art.js'

export const songPiece = s => ({ chart: s.chart, bpm: s.bpm, meter: s.meter, pickup: s.pickup, tune: s.tune, song: s })

export function lesson(l, go, last = null) {
  const steps = l.stages, bar = h('div.steps'), name = h('div.pill.small'), hold = h('main'), prev = round('back', back, tr('上一步', 'Previous step'), { size: 38, pluck: 6 }), head = h('header', round('close', () => go('home'), tr('退出', 'Close'), { size: 38 }), prev, bar, name)
  let { step = 0, scores = [], tricky = null, outOfTune = false, notes = null } = last ?? {}, now = null, hard = null, alone = false
  if (!steps[step]) step = 0                  // the lesson has changed since

  const titleOf = s => s.kind === 'play' ? tr(s.title) : s.kind === 'song' ? tr(findSong(s.song).title) : s.kind === 'meet' ? tr(`认识 ${letterOf(s.spot.midi)}`, `Meet ${letterOf(s.spot.midi)}`)
    : s.kind === 'meetChord' ? tr(`认识 ${CHORDS[s.chord].label} 和弦`, `Meet ${CHORDS[s.chord].label}`) : s.kind === 'tune' ? tr('调音', 'Tune up') : s.kind === 'balloons' ? tr('气球游戏', 'Balloons') : s.kind === 'echo' ? tr('回声游戏', 'Echo') : tr(l.title)
  const total = () => scores.length ? Math.max(1, Math.round(scores.reduce((a, b) => a + (b[1] ?? b), 0) / scores.length)) : 3          // [step, stars]; older copies kept the stars alone

  function played(s) {
    if (s.trickiest) tricky = s.trickiest
    if (s.outOfTune) outOfTune = true
    const h = steps[step].kind !== 'meet' && steps[step].kind !== 'meetChord' ? s.hardest : null
    if (hard?.step === step) hard = null
    if (h && !(hard?.slips > h.slips)) hard = { step, ...h }
    advance(s.stars)
  }
  function advance(stars = null) {
    if (stars !== null) scores = [...scores.filter(x => x[0] !== step), [step, stars]]          // a step done again counts once
    step = alone ? steps.length : step + 1; alone = false          // one step done again leads straight back to the stars
    if (step < steps.length) return show()
    store.finishLesson(l.id, total())
    store.place = { at: 'home' }
    ending()
  }
  const piece = s => s.kind === 'song' ? songPiece(findSong(s.song)) : { chart: new Chart(s.text), bpm: 84 }
  function ending() {
    const redo = hard
    head.hidden = true
    swap(results({ title: tr(l.title), stars: total(), tricky, outOfTune, next: () => go('next', l), home: () => go('home'), tune: () => go('tuner'),
      // Again means playing again: nobody wants to hear the talk a second time.
      again() { const at = f => steps.findIndex(s => f(s.kind)), tune = at(k => k === 'play' || k === 'song'); step = Math.max(0, tune < 0 ? at(k => k !== 'talk') : tune); scores = scores.filter(x => x[0] < step); tricky = null; outOfTune = false; hard = null; head.hidden = false; show() },
      drill: redo && (() => { head.hidden = false; name.textContent = tr('难的那一段', 'The hard bit'); swap(drill(piece(steps[redo.step]), redo, s => { hard = null; tricky = s.trickiest; head.hidden = true; swap(drilled(s, { whole() { step = redo.step; alone = true; head.hidden = false; show() }, next: () => go('next', l), home: () => go('home') })) }, ending, bar.lastChild)) }) }))
  }
  /** One page, or one step, back; from the very first one to the map. */
  function back() {
    if (now?.back?.()) return
    if (step > 0) { step--; show() } else go('home')
  }
  /** While a step needs the strings for its notes, they cannot turn the page. */
  const free = on => { if (on) { prev.dataset.pluck = 6; prev.keyedAt = performance.now() / 1000 } else delete prev.dataset.pluck }
  function make(s) {
    const resume = notes; notes = null
    store.place = { at: 'lesson', id: l.id, step, scores, tricky, outOfTune }
    switch (s.kind) {
      case 'talk': return talk(s.pages, () => advance(), onProgress)
      case 'fingers': return fingerGame(advance, back, onProgress)
      case 'tune': return tuner(true, () => advance(), back)
      case 'meet': return meet(noteCue(s.spot), played, resume, free, back, onProgress)
      case 'meetChord': return meet(chordCue(CHORDS[s.chord]), played, resume, free, back, onProgress)
      case 'play': return new PlayStage({ ...piece(s), mode: { wait: true }, resume, back, onProgress }, played)
      case 'song': return new PlayStage({ ...piece(s), mode: { wait: true }, resume, back, onProgress }, x => { store.finishSong(s.song, x.stars); played(x) })
      case 'balloons': return balloonGame(s.notes, 45, () => advance(3))
      case 'echo': return echoGame(s.notes, 4, () => advance(3), back, onProgress)
    }
  }
  /** The bar of this step fills up while it is played, so everybody sees how much is left. */
  const onProgress = p => bar.children[step]?.style.setProperty('--p', p)
  function swap(next) { now?.stop?.(); now = next; free(!!next.free); next.el.classList.add('enter'); hold.replaceChildren(next.el); next.start?.() }
  function show() {
    bar.replaceChildren(...steps.map((_, i) => h('i' + (i < step ? '.done' : i === step ? '.now' : ''), i === step ? h('b') : null)))
    bar.setAttribute('aria-label', tr(`第 ${step + 1} 步，共 ${steps.length} 步`, `Step ${step + 1} of ${steps.length}`))
    name.textContent = titleOf(steps[step])
    swap(make(steps[step]))
  }
  return { el: h('div.page.play', scenery(chapterOf(l).scene), head, hold), start: show, stop: () => now?.stop?.() }
}

/** Only the two hard bars, three times over. */
export function drill(piece, { from, to }, done, back, bar = null) {
  const stage = new PlayStage({ ...piece, chart: piece.chart.part(from, to, 3), pickup: 0, tune: null, mode: { wait: true }, back, keep: false, onProgress: p => bar?.style.setProperty('--p', p) }, done)
  stage.back = () => { back(); return true }
  return stage
}
/** After the hard bit: now the whole piece is easier. */
export const drilled = (s, { whole, next = null, home }) => results({ title: tr('难的那一段', 'The hard bit'), stars: s.stars, first: s.firstTry, count: s.beats.length, home, again: null, whole, next })

function talk(pages, done, onProgress) {
  const clock = timers(), art = h('div.card.art'), text = h('div.bubble'), friend = bobo(62)
  let i = 0
  const next = () => { voice.stop(); if (++i < pages.length) show(); else done() }, back = () => { if (!i) return false; voice.stop(); i--; show(); return true }
  function show() {
    const p = pages[i], pic = picture(p)
    pic.classList.add('enter'); art.replaceChildren(pic); text.textContent = tr(p.text); onProgress?.((i + 0.5) / pages.length)
    clock.clear()
    clock.after(0.4, () => AUTO ? next() : voice.say(p.text))
    watch()
  }
  const watch = () => { friend.mood = voice.speaking ? 'happy' : 'idle'; clock.after(0.15, watch) }
  return {
    el: h('div.talk', art, h('div.side', text, h('div.row', friend, h('div.gap'), round('speaker', () => voice.say(pages[i].text), tr('再听一遍', 'Hear again'), { color: INK.sky, ink: '#fff', knock: true }), button(tr('好的', 'Next'), next, { ic: 'next', pluck: 1 })))),
    start: show, back, free: true, stop() { clock.clear(); voice.stop() },
  }
}

/** A new note or chord: Bobo plays it, then the child plays it a few times. */
function meet(cue, done, resume, free, leave, onProgress) {
  const clock = timers(), neck = new Neck(), friend = bobo(54), el = h('div.stage')
  let stage = null
  const ring = () => { hub.play(cue); neck.set({ sounding: cue.spots, plucked: hub.now() }) }
  const s = cue.spot, c = cue.chord
  const text = s ? (n => `${n}:2 ${n}:2 ${n} ${n} ${n}:2`)(letterOf(s.midi).replace('♯', '#') + octaveOf(s.midi)) : Array(4).fill(`(${c.id}):2`).join(' ')
  function begin() {
    clock.clear(); voice.stop(); hub.silence(); free(false)
    stage = new PlayStage({ chart: new Chart(text), bpm: 80, mode: { wait: true }, resume, back: leave, onProgress }, done)
    resume = null; el.replaceWith(stage.el); stage.el.classList.add('enter'); stage.start()
  }
  const open = !cue.spots.some(q => q.string === 6)          // where string 6 is the new note, it cannot mean “back” as well
  neck.set({ target: cue })
  el.append(neck.el, h('div.card.meet', friend, h('div.what', h('b', s ? tr(`这是 ${letterOf(s.midi)}，唱作 ${solfegeOf(s.midi)}`, `This is ${letterOf(s.midi)}, sung “${solfegeOf(s.midi)}”`) : tr(`这是 ${c.label} 和弦`, `This is the ${c.label} chord`)), h('span', describe(cue))),
    button(tr('听一下', 'Hear it'), ring, { ic: 'speaker', color: INK.sky, size: 16, pad: 18, knock: true }), button(tr('我来弹', 'My turn'), begin, { ic: 'guitar', size: 16, pad: 18, pluck: 1, note: s?.midi, strum: !!c })))
  const watch = () => { friend.mood = voice.speaking ? 'happy' : 'idle'; clock.after(0.15, watch) }
  return {
    el, free: open,
    /** From the first notes back to where Bobo shows them */
    back() { if (!stage) return false; stage.stop(); stage.el.replaceWith(el); stage = null; store.keepNotes([]); free(open); this.start(); return true },
    start() { if (resume?.length) return begin(); watch(); const show = () => { if (AUTO) return begin(); if (remote.aimed) return clock.after(0.4, show); ring(); clock.after(1.6, () => voice.say(describe(cue))) }; clock.after(0.5, show) },
    stop() { clock.clear(); voice.stop(); stage?.stop() },
  }
}

/** Stars, one after the other, and what to do now. The best next step is the big coral button; every other choice is quieter. */
export function results({ title, stars, first = null, count = null, tricky, outOfTune, again, next = null, home, drill = null, beat = null, up = null, whole = null, tune = null }) {
  const clock = timers(), friend = bobo(104, 'happy'), shine = sparkle(260), words = h('h2', tr(PRAISE[Math.max(0, Math.min(2, stars - 1))]))
  const row = h('div.big', h('div.who', friend, shine), [0, 1, 2].map(i => h('span.star' + (i < stars ? '' : '.off') + (i === 1 ? '.mid' : ''), { style: { '--i': i } }, icon('star'))))
  const wish = [whole && [tr('整首再来', 'The whole song'), whole, 'play'], next && [tr('下一课', 'Next lesson'), next, 'next'], beat && [beat.text, beat.act, beat.ic ?? 'metronome'], up && [up.text, up.act, 'up'], drill && [tr('练难的那段', 'The hard bit'), drill, 'target'], again && [tr('再来一次', 'Again'), again, 'again']].filter(Boolean)
  // With less than three stars the hard bit comes first, unless a new lesson is waiting anyway.
  if (!next && stars < 3) { const i = wish.findIndex(w => w[1] === drill); if (i > 0) wish.unshift(...wish.splice(i, 1)) }
  const quiet = { target: [INK.sun, INK.text], again: [INK.sky, '#fff'], next: [INK.sky, '#fff'], metronome: [INK.leaf, '#fff'], up: ['#7A5BD0', '#fff'] }
  const buttons = wish.slice(0, 3).map(([text, act, ic], i) => button(text, act, { ic, pluck: i + 1, rest: 1.2, ...(i ? { color: quiet[ic][0], ink: quiet[ic][1], size: 16, pad: 17 } : { size: 20, pad: 24 }) }))
  const el = h('div.results', confetti(), h('div.card.panel.ending', row, h('div.words', words,
    count ? h('div.tally', { label: tr(`一次就弹对 ${first} / ${count} 个音`, `${first} of ${count} right first time`) }, h('i', h('b', { style: { width: 100 * first / count + '%' } })), h('span', icon('check', { color: '#14805F' }), `${first} / ${count}`)) : null,
    tricky ? h('p.dark', badge(tricky.finger, 26), h('span', tr(`${letterOf(tricky.midi)}（${tricky.string} 弦 ${tricky.fret} 品）还想再练练`, `${letterOf(tricky.midi)} (string ${tricky.string}, fret ${tricky.fret}) wants more practice`))) : null,
    outOfTune ? h('p.warn', icon('fork'), h('span', tr('吉他有点跑调', 'Your guitar has drifted')), tune ? button(tr('去调音', 'Tune it'), tune, { color: INK.sun, ink: INK.text, size: 14, pad: 14, pluck: 4, rest: 1.2 }) : null) : null),
    h('div.row', round('map', home, tr('回地图', 'Map'), { size: 48, pluck: 6, rest: 1.2 }), buttons.reverse())))
  /** Enough stars for something new: Bobo puts it on. */
  function gift() {
    const hat = unwrap(); if (!hat) return
    words.className = 'ribbon'; words.replaceChildren(icon('hat'), h('span', tr('拨拨的新装扮：', 'New for Bobo: ') + tr(hat.title))); shine.fire(); hub.cheer()
  }
  return {
    el,
    start() {
      if (AUTO) { unwrap(); return void window.bobo.log.push({ title, stars }) }
      for (let i = 0; i < stars; i++) clock.after(0.4 + i * 0.28, () => { hub.playMidi([64, 67, 72][i], undefined, 0.42); if (i === 2) shine.fire() })
      clock.after(1.35, () => voice.say(PRAISE[Math.max(0, Math.min(2, stars - 1))])); clock.after(stars === 3 ? 3.4 : 3, gift)
    },
    stop() { clock.clear(); voice.stop() },
  }
}

// Pictures for the talks

function picture(p) {
  const wide = c => { const n = new Neck({ cls: '.wide' }); n.set({ target: c }); return n.el }
  switch (p.art) {
    case 'parts': return guitarParts()
    case 'hold': return holding()
    case 'fingers': return canvas('.fill', (c, w, hh) => { fitBox(c, w, hh, 220, 250); drawHand(c, f => FINGER[f], new Set([1, 2, 3, 4])) })
    case 'press': return pressing()
    case 'strings': return new Neck({ hand: false, names: true, cls: '.wide' }).el
    case 'pluck': return wide(noteCue({ string: 1, fret: 0, finger: 0, midi: 64 }))
    case 'strum': return wide(chordCue(CHORDS.miniEm))
    case 'chord': return wide(chordCue(CHORDS[p.chord]))
    case 'break_': return h('div.sleep', bobo(130, 'sleepy'), h('b', 'z z z'))
  }
}
export function fitBox(c, w, hh, bw, bh) { const k = Math.min(w / bw, hh / bh); c.translate((w - bw * k) / 2, (hh - bh * k) / 2); c.scale(k, k); return k }

const guitarParts = () => canvas('.fill', (c, w, hh) => {
  const k = Math.min(w / 400, hh / 220), ox = (w - 400 * k) / 2, oy = (hh - 220 * k) / 2, u = view.u
  c.save(); fitBox(c, w, hh, 400, 220); drawGuitar(c); c.restore()
  for (const [t, x, y] of [[tr('琴头', 'head'), 34, 60], [tr('琴颈', 'neck'), 142, 72], [tr('音孔', 'sound hole'), 262, 194], [tr('琴身', 'body'), 330, 22]]) {
    c.font = `900 ${15 * u}px sans-serif`
    const tw = c.measureText(t).width + 20 * u, th = 25 * u, px = Math.max(tw / 2, Math.min(w - tw / 2, ox + x * k)), py = Math.max(th / 2, Math.min(hh - th / 2, oy + y * k))
    box(c, px - tw / 2, py - th / 2, tw, th, th, INK.sky); write(c, t, px, py, 15 * u, '#fff')
  }
})
const holding = () => canvas('.fill', (c, w, hh, t) => {
  const s = Math.min(w / 1.5, hh) * 0.62, x = w / 2, y = hh / 2 - s * 0.06, flip = store.lefty ? -1 : 1
  oval(c, x - s * 0.95, y + s * 0.49, s * 1.9, s * 0.34, alpha(INK.leaf, 0.25))
  drawBobo(c, x, y, s, 'happy', 0.2 + Math.sin(t * 1.6) * 0.05)
  c.save(); c.translate(x, y + s * 0.3); c.scale(flip, 1); c.rotate(14 * Math.PI / 180); const k = Math.min(s * 1.75 / 400, s * 0.96 / 220); c.scale(k, k); c.translate(-200, -110); drawGuitar(c); c.restore()
}, { moving: true, fps: 20, sharp: 2 })

/** Right beside the fret sounds clear; far from it buzzes. */
const pressing = () => canvas('.fill', (c, w, H) => {
  const u = view.u, hh = (H - 10 * u) / 2
  for (const good of [true, false]) {
    const top = good ? 0 : hh + 10 * u, y = hh * 0.36, x = good ? w * 0.56 : w * 0.36, t = hh * 0.36
    c.save(); c.translate(0, top); c.beginPath(); c.roundRect ? c.roundRect(0, 0, w, hh, 12 * u) : c.rect(0, 0, w, hh); c.clip()
    c.fillStyle = grad(c, 0, 0, 0, hh, '#5B382B', '#3B221B'); c.fillRect(0, 0, w, hh)
    for (const f of [0.2, 0.64]) { c.fillStyle = grad(c, w * f - 3 * u, 0, w * f + 3 * u, 0, '#F4F1E8', '#8D8A83'); c.fillRect(w * f - 3 * u, 0, 6 * u, hh) }
    c.fillStyle = '#E9E6DE'; c.fillRect(0, y - 1.5 * u, w, 3 * u)
    box(c, x - t / 2 - 2 * u, y - t / 2 - 2 * u, t + 4 * u, hh * 1.3, t, skin()[1]); box(c, x - t / 2, y - t / 2, t, hh * 1.3, t, skin()[0])
    const text = (good ? '✓ ' : '✕ ') + (good ? tr('贴近品丝', 'Close to the fret') : tr('离得太远', 'Too far away')), col = good ? '#14805F' : '#D2402C'
    c.font = `900 ${15 * u}px sans-serif`
    const tw = c.measureText(text).width + 24 * u, cx = Math.min(w * 0.8, w - tw / 2 - 8 * u)
    box(c, cx - tw / 2, hh * 0.76 - 15 * u, tw, 30 * u, 30 * u, INK.card); write(c, text, cx, hh * 0.76, 15 * u, col)
    c.restore()
  }
})
export { px }
