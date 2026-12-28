// The games and the tuner. Port of Views/Games.swift.
import { OPEN, letterOf, firstPosition, noteCue } from './music.js'
import { INK, FINGER, mix, alpha, h, view, button, round, badge, canvas, icon, timers, animate, pill, px } from './ui.js'
import { bobo, sparkle, drawHand, BONES, oval, poly, write, grad, pick, box, drawBobo } from './art.js'
import { Neck, THICK } from './neck.js'
import { ear, listening, hearing, AUTO } from './stage.js'
import { store, tr } from './store.js'
import { whereIs, TUNING, fingerName } from './lines.js'
import { hub } from './audio.js'
import { voice } from './voice.js'
import { sheet } from './home.js'
import { Tuning, CLOSE } from './tuning.js'
import { confetti } from './art.js'

const any = a => a[Math.floor(Math.random() * a.length)], shuffled = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1])

/** "Which one is finger two?" */
export function fingerGame(done) {
  const clock = timers(), order = [...shuffled([1, 2, 3, 4]), ...shuffled([1, 2, 3, 4]).slice(0, 2)]
  let i = 0, slips = 0, right = null, wrong = null, wrongAt = -9
  const stars = sparkle(220), friend = bobo(64), big = h('div.ask'), dots = h('div.dots'), what = h('b')
  const hand = canvas('.fill', (c, w, hh, t) => {
    const k = Math.min(w / 220, hh / 250); c.translate((w - 220 * k) / 2, (hh - 250 * k) / 2); c.scale(k, k)
    const q = t - wrongAt
    drawHand(c, f => FINGER[f], new Set(right ? [right] : []), wrong && q < 0.3 ? { [wrong]: Math.sin(q * 42) * 7 * (1 - q / 0.3) } : {})
  }, { moving: true })
  hand.onpointerdown = e => {
    const w = hand.clientWidth, hh = hand.clientHeight, k = Math.min(w / 220, hh / 250)
    let x = (e.offsetX - (w - 220 * k) / 2) / k
    const y = (e.offsetY - (hh - 250 * k) / 2) / k
    if (store.lefty) x = 220 - x
    // The nearest finger, measured along its whole length.
    const far = ([, a, b, c, d]) => { const t = Math.max(0, Math.min(1.15, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)) }
    const best = [...BONES].sort((p, q) => far(p) - far(q))[0]
    if (far(best) < 26) tap(best[0])
  }
  function tap(f) {
    if (right || i >= order.length) return
    if (f !== order[i]) { slips++; wrong = f; wrongAt = performance.now() / 1000; friend.mood = 'thinking'; return }
    right = f; wrong = null; stars.fire(); friend.mood = 'happy'
    hub.playMidi(60 + f * 2)
    clock.after(0.8, () => { right = null; if (++i < order.length) show(); else { voice.stop(); done(slips === 0 ? 3 : slips < 3 ? 2 : 1) } })
  }
  function show() {
    const f = order[i]
    friend.mood = 'idle'
    big.replaceChildren(badge(f, 84)); big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop')
    what.textContent = tr(`${f} 号手指`, `finger ${f}`)
    dots.replaceChildren(...order.map((_, k) => h('i' + (k < i ? '.done' : ''))))
    if (AUTO) clock.after(0.2, () => tap(f)); else voice.say(whereIs(f))
  }
  // For anyone who cannot use the picture: the same four choices as buttons.
  const keys = h('div.sr', [1, 2, 3, 4].map(f => h('button', { onclick: () => tap(f) }, fingerName(f))))
  return { el: h('div.fingers', h('div.card.art', hand, stars, keys), h('div.card.side', h('span', tr('点一点', 'Tap')), big, what, dots, friend)), start: show, stop() { clock.clear(); voice.stop() } }
}

/** Balloons carry note names. Play the note and its balloon pops. Nobody loses; missed balloons just float away. */
export function balloonGame(notes, seconds, done, { inset = false } = {}) {
  const id = Symbol('balloons'), clock = timers(), colors = [INK.coral, INK.sun, INK.leaf, INK.sky], secs = () => performance.now() / 1000
  let balloons = [], score = 0, began = 0, counter = 0, over = false, help = true, lastBorn = -99
  const lowest = () => balloons.find(b => !b.popped)
  const neck = new Neck({ names: true, onTouch: store.touchPlay ? s => { hub.play(noteCue(s)); pop(s.midi) } : null })
  const count = h('b', '0'), left = h('i'), hint = button(tr('提示', 'Hints'), () => { help = !help; look() }, { ic: 'yes', color: INK.leaf, size: 14, pad: 12 })
  const sky = canvas('.sky', (c, w, hh) => {
    const u = view.u, t = secs(), W = 74 * u, H = 104 * u
    for (const b of balloons) {
      const age = (t - b.born) / b.life, gone = b.popped ? (t - b.popped) / 0.35 : 0
      if (gone >= 1) continue
      c.save(); c.globalAlpha = 1 - gone; c.translate(w * b.x + Math.sin(age * 9 + b.id) * 12 * u, hh * (1.12 - age * 1.25)); c.scale(1 + gone * 0.7, 1 + gone * 0.7)
      drawBalloon(c, W, H, letterOf(b.spot.midi), colors[b.id % 4], b === lowest()); c.restore()
    }
    left.style.width = 100 * Math.max(0, 1 - (began ? (t - began) / seconds : 0)) + '%'
  }, { moving: true })

  function look() {
    hint.style.setProperty('--c', help ? INK.leaf : INK.bone); hint.style.setProperty('--d', mix(help ? INK.leaf : INK.bone, '#000000', 0.24)); hint.style.setProperty('--ink', help ? '#fff' : INK.text)
    hint.firstChild.replaceWith(icon(help ? 'yes' : 'ring')); hint.setAttribute('aria-pressed', help)
    const b = lowest(); neck.set({ target: help && b ? b.cue : null })
  }
  function aim() {
    const b = lowest(); look()
    hub.expect(b && !store.touchPlay && !over ? { note: b.spot.midi } : null, id)
    if (b && hub.robot) clock.after(0.9, () => { if (lowest() === b && !over) hub.robot.pluck(b.spot.midi) })
  }
  function spawn() {
    const last = balloons[balloons.length - 1]
    let m = any(notes); while (notes.length > 1 && last && m === last.spot.midi) m = any(notes)
    const s = firstPosition(m); if (!s) return
    const first = !lowest()
    balloons.push({ id: counter++, spot: s, cue: noteCue(s), x: 0.12 + Math.random() * 0.76, born: lastBorn = secs(), life: 14, popped: 0 })
    if (first) aim()
  }
  function pop(m) {
    const b = balloons.find(q => !q.popped && q.spot.midi === m)          // any balloon on screen may be popped
    if (!b || over) return
    b.popped = secs(); neck.set({ sounding: [b.spot], plucked: hub.now() })
    count.textContent = ++score; count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop')
    aim()
  }
  function run() {
    const t = secs()
    if (t - began >= seconds) { over = true; hub.expect(null, id); store.record('balloons', score); return done(score) }
    const before = lowest()
    balloons = balloons.filter(b => !(b.popped && t - b.popped > 0.4) && t - b.born <= b.life)
    if (balloons.filter(b => !b.popped).length < 3 && (t - lastBorn > 2.2 || !lowest())) spawn()
    if (lowest() !== before) aim()
    clock.after(0.25, run)
  }
  return {
    el: h('div.balloons' + (inset ? '.inset' : ''), h('div.top', h('div.pill.score', icon('balloon', { color: INK.coral }), count), h('div.time', left), hint, ear(() => hearing() && !over)), sky, neck.el),
    start() { began = secs(); hub.listen(id, true, e => { const b = lowest(); if (e.kind === 'right' && b) pop(b.spot.midi); if (e.kind === 'wrong') pop(e.midi) }); spawn(); run() },
    stop() { clock.clear(); if (began) store.practised(Math.min(seconds, secs() - began)); began = 0; hub.leave(id) },
  }
}
function drawBalloon(c, w, hh, text, color, first) {
  const X = k => (k - 0.5) * w, Y = k => (k - 0.5) * hh
  c.beginPath(); c.moveTo(0, Y(0.76)); c.bezierCurveTo(X(0.62), Y(0.85), X(0.36), Y(0.92), X(0.48), Y(1)); c.strokeStyle = alpha(INK.text, 0.5); c.lineWidth = 1.5; c.stroke()
  poly(c, [[0, Y(0.72)], [X(0.42), Y(0.79)], [X(0.58), Y(0.79)]], mix(color, '#000000', 0.2))
  const g = c.createRadialGradient(X(0.35), Y(0.24), 2, X(0.35), Y(0.24), w * 0.62); g.addColorStop(0, mix(color, '#ffffff', 0.35)); g.addColorStop(1, color)
  oval(c, X(0.03), Y(0.01), w * 0.94, hh * 0.74, g)
  if (first) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.stroke() }
  c.save(); c.translate(X(0.27), Y(0.2)); c.rotate(28 * Math.PI / 180); oval(c, -w * 0.08, -hh * 0.08, w * 0.16, hh * 0.16, 'rgba(255,255,255,.5)'); c.restore()
  write(c, text, 1, Y(0.39) + 1.5, w * 0.42, 'rgba(0,0,0,.25)'); write(c, text, 0, Y(0.39), w * 0.42, '#fff')
}

/** Bobo plays a little phrase; the child plays it back. */
export function echoGame(notes, rounds, done) {
  const id = Symbol('echo'), clock = timers()
  let phrase = [], at = 0, mine = false, roundNo = 1, showing = null, peek = true, slips = 0, began = 0
  const friend = bobo(84), stars = sparkle(170), title = h('h2'), row = h('div.phrase'), no = h('span')
  const neck = new Neck({ names: true, onTouch: store.touchPlay ? s => { if (!mine || at >= phrase.length) return; hub.play(noteCue(s)); s.midi === phrase[at].spot.midi ? hit() : miss() } : null })
  const again = round('again', () => begin(), tr('再听一遍', 'Hear again'), { color: INK.sky, ink: '#fff', size: 40 }), eye = round('eye', () => { peek = !peek; look() }, tr('提示', 'Hints'), { size: 40 })
  function look() {
    title.textContent = mine ? tr('轮到你啦！照样弹一遍', 'Your turn! Play it back') : tr('仔细听……', 'Listen carefully…')
    no.textContent = tr(`第 ${roundNo} 关`, `Round ${roundNo}`)
    row.replaceChildren(...phrase.map((c, i) => h('i' + (i < at ? '.done' : mine && i === at ? '.now' : ''), i < at ? icon('check') : peek ? letterOf(c.spot.midi) : '?')))
    again.disabled = !mine; eye.replaceChildren(icon(peek ? 'eye' : 'eyeoff')); eye.setAttribute('aria-pressed', peek)
    neck.set({ target: peek ? (mine ? phrase[at] ?? null : showing) : null, sounding: showing ? showing.spots : [] })
  }
  const show = c => { showing = c; neck.set({ plucked: hub.now() }); look() }
  function newRound() {
    const n = Math.min(6, 1 + Math.floor((roundNo + 1) / 2)); let last = -1
    phrase = Array.from({ length: n }, () => { let m = any(notes); while (notes.length > 1 && m === last) m = any(notes); last = m; return noteCue(firstPosition(m)) })
    begin()
  }
  function begin() {
    clock.clear(); hub.expect(null, id)
    mine = false; at = 0; slips = 0; showing = null; friend.mood = 'listening'; look()
    phrase.forEach((c, i) => clock.after(0.8 + i * 0.75, () => { hub.play(c); show(c) }))
    const end = 0.8 + phrase.length * 0.75 + 0.4
    clock.after(end, () => { hub.silence(); showing = null; look() })
    clock.after(end + 0.15 + hub.delay, () => { hub.forget(); mine = true; friend.mood = 'idle'; look(); ask() })
  }
  function ask() {
    const c = phrase[at], i = at
    if (!c) return
    if (!store.touchPlay) hub.expect({ note: c.spot.midi }, id)
    if (hub.robot) clock.after(0.7, () => { if (at === i && mine) hub.robot.pluck(c.spot.midi) })
  }
  function hit() {
    stars.fire(); const c = phrase[at++]; show(c)
    if (at < phrase.length) return ask()
    hub.expect(null, id); mine = false; friend.mood = 'happy'; look(); title.textContent = tr('太棒了！', 'Well done!')
    store.record('echo', roundNo)
    clock.after(1.3, () => { if (rounds && roundNo >= rounds) return done(roundNo); roundNo++; newRound() })
  }
  function miss() { friend.mood = 'thinking'; if (++slips >= 2) peek = true; if (slips >= 4) begin(); else look() }
  return {
    el: h('div.echo', h('div.card.top', h('div.who', friend, stars), h('div.what', title, row), h('div.side', no, h('div.row', again, eye, ear(() => hearing() && mine)), rounds ? null : button(tr('不玩了', 'Finish'), () => done(roundNo - 1), { color: INK.bone, ink: INK.text, size: 13, pad: 14 }))), neck.el),
    start() { began = hub.now(); hub.listen(id, true, e => { if (!mine || at >= phrase.length) return; if (e.kind === 'right') hit(); else if (e.kind === 'wrong') miss() }); newRound() },
    stop() { clock.clear(); if (began) store.practised(hub.now() - began); began = 0; hub.leave(id) },
  }
}

export function tuner(guided, done) {
  const id = Symbol('tuner'), clock = timers(), t = new Tuning(), good = t.good
  let quiet = 0
  const secs = () => performance.now() / 1000, live = () => t.live(secs())
  const friend = bobo(78, 'listening'), text = h('h2'), row = h('div.strings'), stars = sparkle(120)
  let drawn = 0
  const gauge = canvas('.gauge', (c, w, hh) => {
    const u = view.u, y = hh * 0.62; if (t.state(secs()) !== 'wait') drawn += (t.off - drawn) * 0.25
    box(c, w * 0.02, y - 10 * u, w * 0.96, 20 * u, 20 * u, grad(c, 0, 0, w, 0, [0, INK.sky], [0.46, INK.leaf], [0.54, INK.leaf], [1, INK.coral])); box(c, w / 2 - 3 * u, y - 19 * u, 6 * u, 38 * u, 6 * u, '#fff')
    const x = w / 2 + w * 0.46 * drawn / 120, d = 38 * u, top = hh * 0.3 - d / 2
    pick(c, x - d / 2, top, d, d * 1.05); c.fillStyle = live() ? INK.coral : '#C9C8D2'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.5 * u; c.stroke()
  }, { moving: true })
  const finish = button('', done, { ic: 'next', size: 16 })
  finish.append(h('span'))
  function advice() {
    if (hub.mic !== 'granted') return tr('需要打开麦克风才能调音', 'The microphone is needed for tuning')
    const n = t.string, tighter = t.shown < 0
    switch (t.state(secs())) {
      case 'good': return tr('准了！', 'In tune!')
      case 'pluck': return tr(`拨响第 ${n} 弦`, `Pluck string ${n}`)
      case 'here': return tr('对了，就是这里！', "That's it!")
      case 'wait': return tr('我听听……', 'Listening…')
      case 'low': return tr('低了，慢慢拧紧一点', 'Too low. Tighten slowly')
      case 'high': return tr('高了，慢慢松一点', 'Too high. Loosen slowly')
      case 'far low': return tr('低很多，慢慢拧紧', 'Much too low. Keep tightening slowly')
      case 'far high': return tr('高很多，慢慢放松', 'Much too high. Keep loosening slowly')
      case 'other': return tr(`听起来像第 ${t.other} 弦。如果就是第 ${n} 弦，慢慢${tighter ? '拧紧' : '放松'}`, `Sounds like string ${t.other}. If this is string ${n}, ${tighter ? 'tighten' : 'loosen'} slowly`)
    }
  }
  const choose = s => { t.choose(s); hub.tune(OPEN[s], heard); look() }
  function look() {
    row.replaceChildren(...[6, 5, 4, 3, 2, 1].map(s => h('button' + (s === t.string ? '.now' : '') + (good.has(s) ? '.good' : ''), { onclick: () => choose(s), label: tr(`第 ${s} 弦`, `String ${s}`) + (good.has(s) ? tr('，已调准', ', in tune') : '') },
      h('i', good.has(s) ? icon('check') : letterOf(OPEN[s]), s === t.string ? stars : null), h('span', tr(`${s} 弦`, `string ${s}`)), h('u', { style: { height: px(THICK[s]), background: s >= 4 ? '#B98A52' : '#9B98A8' } }))))
    const all = good.size === 6
    finish.lastChild.textContent = all ? tr('全部准了！', 'All in tune!') : tr('先这样', 'Good for now')
    finish.style.setProperty('--c', all ? INK.leaf : INK.bone); finish.style.setProperty('--d', mix(all ? INK.leaf : INK.bone, '#000000', 0.24)); finish.style.setProperty('--ink', all ? '#fff' : INK.text)
    help.hidden = !guided || all
  }
  const help = h('div.pill.small', tr('可以请爸爸妈妈帮忙拧', 'Ask a grown-up to help turn'))
  function follow() {
    clock.after(0.045, follow)
    const line = advice(); if (text.textContent !== line) text.textContent = line
    friend.mood = live() && Math.abs(t.shown) < CLOSE || t.state(secs()) === 'good' ? 'happy' : 'listening'
  }
  function heard(reading, loud) {
    const now = secs()
    if (now < quiet) return
    const news = t.hear(reading, now, voice.speaking, loud)
    if (news) look()
    if (news !== 'good') return
    stars.fire()
    const s = t.string, on = () => { if (t.string !== s || !good.has(s) || !t.next) return; if (secs() < t.resting) return clock.after(0.1, on); choose(t.next) }
    clock.after(0.95, on)
  }
  look()
  return {
    el: h('div.tuner', h('div.card.dial', friend, h('div.what', text, gauge), listening(() => hub.mic === 'granted' && hub.hears && hub.running)), h('div.card', row),
      h('div.row', button(tr('听准的音', 'Hear the note'), () => { hub.playMidi(OPEN[t.string]); quiet = secs() + 3.6 }, { ic: 'speaker', color: INK.sky, size: 16 }), h('div.gap'), help, finish)),
    start() { hub.listen(id, true, () => {}); if (AUTO) return void clock.after(0.4, done); if (guided) voice.say(TUNING); hub.tune(OPEN[t.string], heard); follow() },
    stop() { clock.clear(); voice.stop(); hub.tune(null, null); hub.leave(id) },
  }
}

export function gamesMenu(go) {
  const card = (title, text, key, to, art) => h('button.card.choice', { onclick: () => go(to) }, art, h('b', title), h('span', text), h('em', icon('trophy'), tr(`最好成绩 ${store.best(key)}`, `Best ${store.best(key)}`)))
  const three = canvas('.pic', (c, w, hh) => [INK.coral, INK.sky, INK.sun].forEach((col, i) => { c.save(); c.translate(w / 2 + [-1, 1, 0][i] * hh * 0.42, hh * (i === 2 ? 0.46 : 0.58)); drawBalloon(c, hh * 0.56, hh * 0.8, ['G', 'E', 'B'][i], col, false); c.restore() }))
  const friend = canvas('.pic', (c, w, hh, t) => drawBobo(c, w / 2, hh / 2, hh / 1.55, 'listening', t), { moving: true, fps: 30 })
  return { el: sheet(tr('游戏', 'Games'), 'seaside', () => go('home'), h('div.choices',
    card(tr('气球', 'Balloons'), tr('弹出气球上的音，气球就会爆开', 'Play the note on a balloon to pop it'), 'balloons', 'balloons', three),
    card(tr('回声山谷', 'Echo Valley'), tr('拨拨弹一句，你照样弹回来', 'Bobo plays a phrase, you play it back'), 'echo', 'echo', friend))) }
}
/** A game on its own: play, see the score, play again. */
export function arcade(kind, go) {
  const main = h('div.fillbox'); let now = null
  const play = () => { now?.stop(); now = kind === 'balloons' ? balloonGame(store.knownNotes, 60, over, { inset: true }) : echoGame(store.knownNotes, null, over); main.replaceChildren(now.el); now.start() }
  const over = score => {
    now.stop(); now = null; hub.cheer()
    main.replaceChildren(h('div.results', confetti(), h('div.card.panel', bobo(100, 'happy'), h('strong', String(score)), h('div.row', round('back', () => go('games'), tr('返回', 'Back'), { size: 48 }), button(tr('再来一次', 'Again'), play, { ic: 'again' })))))
  }
  const el = sheet(kind === 'echo' ? tr('回声山谷', 'Echo Valley') : '', kind === 'echo' ? 'woods' : 'seaside', () => go('games'), main)
  if (kind === 'balloons') el.classList.add('lift')
  return { el, start: play, stop: () => now?.stop() }
}
export { pill, animate }
