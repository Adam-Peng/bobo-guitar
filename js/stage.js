// The practice screen: a road of notes above, the guitar below, one clear instruction in between. Port of Views/PlayStage.swift.
import { PlaySession } from './session.js'
import { letterOf, solfegeOf } from './music.js'
import { INK, FINGER, mix, alpha, canvas, h, view, button, badge, icon, timers, animate, calm } from './ui.js'
import { oval, box, rr, line, write, drawBobo, drawSparkle } from './art.js'
import { Neck, THICK } from './neck.js'
import { store, tr } from './store.js'
import { describe } from './lines.js'
import { hub } from './audio.js'
import { help, helper } from './remote.js'

export const AUTO = new URLSearchParams(location.search).has('auto')

/** A little ear that glows while the app is listening, so nobody wonders whether it hears them. */
export function listening(isOn) {
  const glow = h('i'), el = h('span.listening', glow, h('b', icon('ear')))
  animate(el, () => {
    const on = isOn()
    if (el.on !== on) { el.on = on; el.classList.toggle('on', on); el.setAttribute('aria-label', on ? tr('正在听', 'Listening') : tr('没有在听', 'Not listening')) }
    if (on) glow.style.transform = `scale(${1 + hub.level * 0.5})`
  })
  return el
}
export const hearing = () => hub.mic === 'granted' && hub.hears && hub.running && !store.touchPlay
/** The ear, or, while the screen is played instead of a guitar, the way back to listening: nobody should strum unheard and wonder why. */
export const ear = isOn => store.touchPlay ? button(tr('改用吉他弹', 'Use my guitar'), () => hub.useGuitar?.(), { ic: 'mic', color: INK.leaf, size: 13, pad: 14 }) : listening(isOn)

export class PlayStage {
  constructor(opts, done) {
    const clock = timers(), s = this.s = new PlaySession({ ...opts, hub, store, after: clock.after, auto: AUTO })
    this.neck = new Neck({ onTouch: store.touchPlay && !s.listening ? p => s.touch(p) : null })
    this.road = canvas('.road', (c, w, hh) => this.drawRoad(c, w, hh), { moving: true })
    this.said = h('div.said')
    this.skip = button(tr('先跳过', 'Skip'), () => s.skip(), { color: INK.bone, ink: INK.text, size: 13, pad: 14 })
    this.hear = button(tr('听一下', 'Hear it'), () => s.demo(), { ic: 'speaker', color: INK.sky, size: 13, pad: 14 })
    this.leave = opts.back
    this.bar = h('div.bar', this.said, this.skip, this.hear, s.patient ? helper(() => this.callBobo()) : null, ear(() => hearing() && s.running && !s.listening && !s.demoing))
    this.el = h('div.stage', this.road, this.bar, this.neck.el)
    this.bobo = { y: null }; this.cheers = 0; this.cheeredAt = -9; this.last = 0; this.combo = null; this.onProgress = opts.onProgress; this.keep = opts.keep ?? true
    s.onChange = () => this.update()
    s.onFinish = () => { if (AUTO) window.bobo.log.push({ notes: s.beats.length, first: s.firstTry, stars: s.stars, odd: s.beats.filter(b => !['first', 'hit'].includes(s.marks.get(b.id))).map(b => `${b.start}:${b.cue.spots.map(q => q.midi)}=${s.marks.get(b.id)}`) }); done(s) }
    this.update()
  }
  start() { this.s.start() }
  stop() { this.shut?.(); this.s.stop() }
  /** Two knocks, or a touch on the fist: the music waits, and the strings answer Bobo instead. */
  callBobo() {
    const s = this.s, quiet = { color: INK.bone, ink: INK.text }
    if (!s.pause()) return
    this.shut = help(this.el.closest('.page'), [
      { text: tr('接着弹', 'Keep playing'), ic: 'play', pluck: 1, act: () => s.goOn() },
      { text: tr('听一下这个音', 'Hear this one'), ic: 'speaker', color: INK.sky, pluck: 2, act: () => { s.goOn(); s.demo() } },
      { text: tr('跳过这个音', 'Skip this one'), ic: 'next', ...quiet, pluck: 3, act: () => { s.goOn(); s.skip() } },
      this.leave && { text: tr('回上一步', 'Go back'), ic: 'back', ...quiet, pluck: 6, act: this.leave },
    ])
  }

  update() {
    if (this.keep && this.s.patient && this.s.index !== this.kept) { this.kept = this.s.index; store.keepNotes([...this.s.marks.values()]) }
    const s = this.s, cue = s.finished ? null : s.current?.cue ?? null
    if (s.cheers !== this.cheers) {
      this.cheers = s.cheers; this.cheeredAt = performance.now() / 1000; this.neck.cheer(s.lastSpots)
      if (s.streak && s.streak % 5 === 0) this.combo = { n: s.streak, at: this.cheeredAt }          // five right in a row
    }
    this.onProgress?.(s.progress)
    this.neck.set({ target: cue, heard: s.hint?.spot ?? null, sounding: s.lastSpots, plucked: s.plucked })
    const key = s.hint ? s.hint.text : cue
    if (key !== this.key) {
      this.key = key
      this.bar.classList.toggle('hint', !!s.hint)
      this.said.replaceChildren(...this.words(cue).filter(Boolean))
      this.said.classList.remove('pop'); void this.said.offsetWidth; this.said.classList.add('pop')
      this.fit()
    }
    const on = s.patient && !s.finished
    this.skip.hidden = !(on && (s.misses >= 4 || s.idle))
    this.hear.hidden = !on
    this.hear.disabled = s.demoing
    this.hear.classList.toggle('nudge', s.idle)
  }
  /** One line only: shrink a long one instead of cutting it off. */
  fit() { const e = this.said; e.style.fontSize = ''; requestAnimationFrame(() => { for (let i = 0, k = 1; i < 4 && k > 0.6 && e.scrollWidth > e.clientWidth; i++) { k = Math.max(0.6, k * 0.99 * e.clientWidth / e.scrollWidth); e.style.fontSize = `calc(18 * ${k} * var(--u))` } }) }
  words(cue) {
    if (this.s.hint) return [icon('bulb', { color: INK.sun }), h('span', this.s.hint.text)]
    if (!cue) return []
    if (cue.spot) return [badge(cue.spot.finger, 30), h('span', describe(cue)), h('span.letter', letterOf(cue.spot.midi)), h('span.sol', solfegeOf(cue.spot.midi))]
    return [...cue.chord.fretted.map(q => badge(q.finger, 26)), h('span', describe(cue))]
  }

  /** The six strings as a road: notes roll toward Bobo, who hops onto each one when it is played. */
  drawRoad(c, w, hh) {
    const s = this.s, u = view.u, now = performance.now() / 1000, pos = s.position(), nowX = w * 0.22, gap = hh / 7, r = Math.min(gap * 0.72, 19 * u)
    const Y = q => { const raw = gap * (7 - q); return store.thinOnTop ? hh - raw : raw }
    this.shortest ??= Math.min(...s.beats.map(b => b.length))
    const step = Math.max(w * (s.meter === 6 ? 0.06 : 0.092), (2 * r + 4) / this.shortest), X = t => nowX + (t - pos) * step

    for (let b = s.pickup % s.meter; b <= s.chart.length + 0.01; b += s.meter) { const x = X(b) - r - 5 * u; if (x > 0 && x < w) line(c, [[x, gap], [x, gap * 6]], alpha(INK.text, 0.16), 2 * u, 'butt') }
    for (let q = 1; q <= 6; q++) line(c, [[0, Y(q)], [w, Y(q)]], q >= 4 ? '#B98A52' : '#9B98A8', THICK[q] * 0.75 * u, 'butt')
    // The line where notes are played
    // Rolling, it flashes with the beat instead of a click; standing still, it breathes: now it is your turn.
    const each = s.meter === 6 ? 3 : 1, since = (((pos - s.pickup % s.meter) % each + each) % each) * s.secondsPerBeat, glow = !s.halting || !s.running || s.demoing || s.paused ? 0 : s.stands ? (calm() ? 0.6 : 0.5 - 0.5 * Math.cos(now * 4)) : Math.max(0, 1 - since / 0.22) * 0.8
    box(c, nowX - r * 1.25, gap * 0.35, r * 2.5, hh - gap * 0.7, r, alpha(INK.sun, 0.26 + 0.3 * glow))
    c.beginPath(); rr(c, nowX - r * 1.25, gap * 0.35, r * 2.5, hh - gap * 0.7, r); c.strokeStyle = INK.sun; c.lineWidth = (2.4 + 2.6 * glow) * u; c.stroke()

    // A note played by mistake stands on its own string. Close to the right note it moves aside just far enough that both can be read.
    const goal = s.current?.cue.spots[0], odd = goal && s.hint?.spot, slip = odd && { r: r * 0.95, y: Y(odd.string), x: nowX + Math.sqrt(Math.max(0, (r * 2.2) ** 2 - (Y(odd.string) - Y(goal.string)) ** 2)) }
    for (const b of s.beats) {
      const x = X(b.start)
      if (x > w + r * 3) break
      if (x + b.length * step < -r * 3) continue
      const mark = s.marks.get(b.id), done = mark && mark !== 'missed', active = b === s.current, first = b.cue.spots[0]
      c.globalAlpha = done ? Math.max(0, 0.42 - (pos - b.start) * 0.12) : mark === 'missed' ? 0.3 : active ? 1 : 0.94
      if (slip && !active && x > nowX && b.cue.spots.some(q => Math.hypot(x - slip.x, Y(q.string) - slip.y) < r + slip.r)) c.globalAlpha = 0.2          // what comes next makes room for it
      if (b.cue.spot) {
        const tail = b.length * step - r * 1.6                         // long notes trail behind
        if (b.length > 1 && tail > 0) box(c, x, Y(first.string) - r * 0.36, tail, r * 0.72, r * 0.36, first.finger ? alpha(FINGER[first.finger], 0.5) : '#E8D6AE')
        this.gem(c, x, Y(first.string), active ? r * 1.12 : r, first, done)
      } else {
        const ys = b.cue.spots.map(q => Y(q.string)), top = Math.min(...ys), low = Math.max(...ys), size = [r * 2, low - top + r * 1.9]
        box(c, x - r, top - r * 0.95 + 3 * u, ...size, r, 'rgba(0,0,0,.18)'); box(c, x - r, top - r * 0.95, ...size, r, '#6C63C7')
        for (const q of b.cue.spots) this.gem(c, x, Y(q.string), r * 0.62, q, done)
        write(c, b.cue.chord.label, x + r * 1.2, top - r * 0.15, r * 0.95, INK.text, 900, 'left')
      }
    }
    c.globalAlpha = 1
    if (slip) this.drawSlip(c, slip.x, slip.y, slip.r, odd, now - this.neck.heardAt)

    const here = s.current?.cue.spots[0], want = here ? Math.max(hh * 0.3, Math.min(hh * 0.72, Y(here.string))) : hh / 2, dt = Math.min(0.1, now - this.last), B = this.bobo
    this.last = now
    if (B.y === null) { B.y = want; B.v = 0 }
    for (let k = 0; k < 4; k++) { const d = dt / 4; B.v += (-2 * 0.55 * 16.5 * B.v - 16.5 * 16.5 * (B.y - want)) * d; B.y += B.v * d }
    drawBobo(c, nowX - Math.min(hh * 0.4, 58 * u), B.y, Math.min(hh * 0.44, 62 * u), s.hint || s.stands ? 'thinking' : s.streak >= 4 || s.finished ? 'happy' : 'idle', now)
    const hit = s.lastSpots[0]
    drawSparkle(c, nowX, hit ? Y(hit.string) : hh / 2, hh * 0.8, now - this.cheeredAt)
    if (this.combo && now - this.combo.at < 1.5) this.drawCombo(c, nowX, hh, now - this.combo.at)
    if (s.countIn && s.countIn <= 12) {
      c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.lineWidth = hh * 0.09
      const n = String(s.countIn); write(c, n, w / 2, hh / 2, hh * 0.55, INK.coral); c.strokeText(n, w / 2, hh / 2 + hh * 0.022); write(c, n, w / 2, hh / 2, hh * 0.55, INK.coral)
    }
  }
  /** Five, ten, fifteen right in a row: a star with the number jumps up beside Bobo. */
  drawCombo(c, x, hh, t) {
    const grow = calm() ? 1 : t < 0.18 ? t / 0.18 * 1.25 : 1 + 0.25 * Math.max(0, 1 - (t - 0.18) / 0.15), r = hh * 0.27 * grow
    c.save(); c.globalAlpha = Math.min(1, (1.5 - t) / 0.35); c.translate(x + hh * 0.62, hh * 0.36 - (calm() ? 0 : t * hh * 0.05)); c.rotate(calm() ? 0 : Math.sin(t * 9) * 0.07)
    const star = q => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? q * 0.62 : q; c.lineTo(Math.cos(a) * k, Math.sin(a) * k) } c.closePath() }
    c.lineJoin = 'round'; star(r); c.strokeStyle = '#fff'; c.lineWidth = r * 0.42; c.stroke(); c.strokeStyle = INK.sun; c.lineWidth = r * 0.2; c.stroke(); c.fillStyle = INK.sun; c.fill()
    write(c, String(this.combo.n), 0, r * 0.05, r * 0.72, INK.text); c.restore()
  }
  /** The note that was played instead: the same dashed ring as on the neck below, with a cross. */
  drawSlip(c, x, y, q, s, t) {
    const u = view.u, k = calm() ? 1 : t < 0.14 ? t / 0.14 * 1.2 : 1 + 0.2 * Math.max(0, 1 - (t - 0.14) / 0.12), e = q * 0.44
    c.save(); c.translate(x, y); c.scale(k, k)
    oval(c, -q, -q + q * 0.17, q * 2, q * 2, 'rgba(0,0,0,.22)'); oval(c, -q, -q, q * 2, q * 2, '#fff')
    c.setLineDash([5 * u, 4 * u]); c.beginPath(); c.arc(0, 0, q - 1.4 * u, 0, 7); c.strokeStyle = INK.text; c.lineWidth = 2.8 * u; c.stroke(); c.setLineDash([])
    write(c, String(s.finger), 0, 0, q * 1.15, INK.text)
    c.translate(q * 0.74, -q * 0.74); oval(c, -e * 1.22, -e * 1.22, e * 2.44, e * 2.44, '#fff'); oval(c, -e, -e, e * 2, e * 2, INK.coral)
    for (const d of [1, -1]) line(c, [[-e * 0.4, -e * 0.4 * d], [e * 0.4, e * 0.4 * d]], '#fff', e * 0.34)
    c.restore()
  }
  gem(c, x, y, r, s, done) {
    const col = FINGER[s.finger], ink = s.finger === 0 || s.finger === 2 ? INK.text : '#fff'
    oval(c, x - r, y - r + r * 0.17, r * 2, r * 2, mix(col, '#000000', 0.32)); oval(c, x - r, y - r, r * 2, r * 2, col)
    oval(c, x - r * 0.62, y - r * 0.82, r * 1.24, r * 0.66, 'rgba(255,255,255,.3)')
    c.beginPath(); c.arc(x, y, r, 0, 7); c.strokeStyle = s.finger ? '#fff' : alpha(INK.text, 0.65); c.lineWidth = r * 0.13; c.stroke()
    if (done) line(c, [[x - r * 0.42, y + r * 0.04], [x - r * 0.1, y + r * 0.36], [x + r * 0.46, y - r * 0.34]], ink, r * 0.24)
    else write(c, String(s.finger), x, y, r * 1.2, ink)
  }
}
