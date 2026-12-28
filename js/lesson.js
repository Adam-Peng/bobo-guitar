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

export const songPiece = s => ({ chart: s.chart, bpm: s.bpm, meter: s.meter, pickup: s.pickup, tune: s.tune })

export function lesson(l, go, last = null) {
  const steps = l.stages, bar = h('div.steps'), name = h('div.pill.small'), hold = h('main'), prev = round('back', back, tr('上一步', 'Previous step'), { size: 38, pluck: 6 }), head = h('header', round('close', () => go('home'), tr('退出', 'Close'), { size: 38 }), prev, bar, name)
  let { step = 0, scores = [], tricky = null, outOfTune = false, notes = null } = last ?? {}, now = null
  if (!steps[step]) step = 0                  // the lesson has changed since

  const titleOf = s => s.kind === 'play' ? tr(s.title) : s.kind === 'song' ? tr(findSong(s.song).title) : s.kind === 'meet' ? tr(`认识 ${letterOf(s.spot.midi)}`, `Meet ${letterOf(s.spot.midi)}`)
    : s.kind === 'meetChord' ? tr(`认识 ${CHORDS[s.chord].label} 和弦`, `Meet ${CHORDS[s.chord].label}`) : s.kind === 'tune' ? tr('调音', 'Tune up') : s.kind === 'balloons' ? tr('气球游戏', 'Balloons') : s.kind === 'echo' ? tr('回声游戏', 'Echo') : tr(l.title)
  const total = () => scores.length ? Math.max(1, Math.round(scores.reduce((a, b) => a + (b[1] ?? b), 0) / scores.length)) : 3          // [step, stars]; older copies kept the stars alone

  function played(s) { if (s.trickiest) tricky = s.trickiest; if (s.outOfTune) outOfTune = true; advance(s.stars) }
  function advance(stars = null) {
    if (stars !== null) scores = [...scores.filter(x => x[0] !== step), [step, stars]]          // a step done again counts once
    if (++step < steps.length) return show()
    store.finishLesson(l.id, total())
    store.place = { at: 'home' }
    head.hidden = true
    swap(results({ title: tr(l.title), stars: total(), tricky, outOfTune, again() { step = 0; scores = []; tricky = null; outOfTune = false; head.hidden = false; show() }, next: () => go('next', l), home: () => go('home') }))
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
      case 'talk': return talk(s.pages, () => advance())
      case 'fingers': return fingerGame(advance, back)
      case 'tune': return tuner(true, () => advance(), back)
      case 'meet': return meet(noteCue(s.spot), played, resume, free, back)
      case 'meetChord': return meet(chordCue(CHORDS[s.chord]), played, resume, free, back)
      case 'play': return new PlayStage({ chart: new Chart(s.text), bpm: 84, mode: { wait: true }, resume, back }, played)
      case 'song': return new PlayStage({ ...songPiece(findSong(s.song)), mode: { wait: true }, resume, back }, x => { store.finishSong(s.song, x.stars); played(x) })
      case 'balloons': return balloonGame(s.notes, 45, () => advance(3))
      case 'echo': return echoGame(s.notes, 4, () => advance(3), back)
    }
  }
  function swap(next) { now?.stop?.(); now = next; free(!!next.free); next.el.classList.add('enter'); hold.replaceChildren(next.el); next.start?.() }
  function show() {
    bar.replaceChildren(...steps.map((_, i) => h('i' + (i < step ? '.done' : i === step ? '.now' : ''))))
    bar.setAttribute('aria-label', tr(`第 ${step + 1} 步，共 ${steps.length} 步`, `Step ${step + 1} of ${steps.length}`))
    name.textContent = titleOf(steps[step])
    swap(make(steps[step]))
  }
  return { el: h('div.page.play', scenery(chapterOf(l).scene), head, hold), start: show, stop: () => now?.stop?.() }
}

function talk(pages, done) {
  const clock = timers(), art = h('div.card.art'), text = h('div.bubble'), friend = bobo(62)
  let i = 0
  const next = () => { voice.stop(); if (++i < pages.length) show(); else done() }, back = () => { if (!i) return false; voice.stop(); i--; show(); return true }
  function show() {
    const p = pages[i], pic = picture(p)
    pic.classList.add('enter'); art.replaceChildren(pic); text.textContent = tr(p.text)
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
function meet(cue, done, resume, free, leave) {
  const clock = timers(), neck = new Neck(), friend = bobo(54), el = h('div.stage')
  let stage = null
  const ring = () => { hub.play(cue); neck.set({ sounding: cue.spots, plucked: hub.now() }) }
  const s = cue.spot, c = cue.chord
  const text = s ? (n => `${n}:2 ${n}:2 ${n} ${n} ${n}:2`)(letterOf(s.midi).replace('♯', '#') + octaveOf(s.midi)) : Array(4).fill(`(${c.id}):2`).join(' ')
  function begin() {
    clock.clear(); voice.stop(); hub.silence(); free(false)
    stage = new PlayStage({ chart: new Chart(text), bpm: 80, mode: { wait: true }, resume, back: leave }, done)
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

export function results({ title, stars, first = null, count = null, tricky, outOfTune, again, next = null, home }) {
  const clock = timers(), row = h('div.big', bobo(96, 'happy'), [0, 1, 2].map(i => h('span.star' + (i < stars ? '' : '.off') + (i === 1 ? '.mid' : ''), { style: { '--i': i } }, icon('star'))))
  const el = h('div.results', confetti(), h('div.card.panel', row, h('h2', tr(PRAISE[Math.max(0, Math.min(2, stars - 1))])),
    count ? h('p', tr(`一次就弹对 ${first} / ${count} 个音`, `${first} of ${count} right first time`)) : null,
    tricky ? h('p.dark', badge(tricky.finger, 26), h('span', tr(`${letterOf(tricky.midi)}（${tricky.string} 弦 ${tricky.fret} 品）还想再练练`, `${letterOf(tricky.midi)} (string ${tricky.string}, fret ${tricky.fret}) wants more practice`))) : null,
    outOfTune ? h('p.warn', icon('fork'), h('span', tr('吉他有点跑调，先去调音吧', 'Your guitar has drifted. Time to tune!'))) : null,
    h('div.row', round('map', home, tr('回地图', 'Map'), { size: 48, pluck: 6, rest: 1.2 }), button(tr('再来一次', 'Again'), again, { ic: 'again', color: INK.sky, pluck: next ? 2 : 1, rest: 1.2 }), next ? button(tr('下一课', 'Next lesson'), next, { ic: 'next', pluck: 1, rest: 1.2 }) : null)))
  return {
    el,
    start() {
      if (AUTO) { return void window.bobo.log.push({ title, stars }) }
      hub.cheer(); clock.after(0.9, () => voice.say(PRAISE[Math.max(0, Math.min(2, stars - 1))]))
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
