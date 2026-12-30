// The drawn guitar neck with the hand that shows which finger goes where. Port of Views/Neck.swift.
// By default the thick string is on top and the hand reaches up from below, just as the guitar feels in your arms;
// settings can flip it to match printed tab, or mirror it for lefties.
import { OPEN, spot, letterOf, firstPosition } from './music.js'
import { INK, FINGER, mix, alpha, canvas, h, view, calm } from './ui.js'
import { oval, box, rr, line, grad, write, pick, drawBadge, drawSparkle, skin } from './art.js'
import { random } from './synth.js'
import { store, tr } from './store.js'
import { describe } from './lines.js'
import { hub } from './audio.js'

export const THICK = [0, 1.5, 1.9, 2.4, 3.1, 3.9, 4.8]
const reach = n => 1 - 2 ** (-n / 12)

class Layout {
  constructor(w, hh, hand) {
    Object.assign(this, { w, hh, hand, lefty: store.lefty, thinOnTop: store.thinOnTop })
    this.nut = w * 0.12; this.end = w * 0.74; this.neckHeight = hh * (hand ? 0.68 : 0.88); this.margin = hh * 0.05; this.gap = this.neckHeight / 6.5
    this.pluckX = this.fx(w * 0.875)
  }
  fx(x) { return this.lefty ? this.w - x : x }
  fy(y) { return this.thinOnTop ? this.hh - y : y }
  /** Unmirrored x of a fret wire; 0 is the nut. */
  wire(n) { return this.nut + (this.end - this.nut) * reach(n) / reach(4.45) }
  fretWidth(n) { return this.wire(n) - this.wire(n - 1) }
  /** Fingers belong just behind the wire, not in the middle of the space. */
  press(f) { return this.wire(f - 1) + this.fretWidth(f) * 0.62 }
  y(string) { return this.fy(this.margin + this.gap * (6 - string + 0.75)) }
  /** Fingers that share a fret stand side by side, the lower number nearer the nut. */
  point(s, all = []) {
    const p = { x: this.fx(s.fret === 0 ? this.nut * 0.52 : this.press(s.fret)), y: this.y(s.string) }
    const mates = all.filter(m => m.fret === s.fret && m.fret > 0).map(m => m.finger).sort(), i = mates.indexOf(s.finger)
    if (mates.length > 1 && i >= 0) {
      const shift = (i - (mates.length - 1) / 2) * this.fretWidth(s.fret) * (mates.length > 2 ? 0.3 : 0.34) - this.fretWidth(s.fret) * 0.06
      p.x += this.lefty ? -shift : shift
    }
    return p
  }
  nearest(px, py) {
    const x = this.fx(px), string = [1, 2, 3, 4, 5, 6].reduce((a, b) => Math.abs(this.y(b) - py) < Math.abs(this.y(a) - py) ? b : a)
    return x < this.nut || x > this.end ? spot(string, 0) : spot(string, [1, 2, 3, 4].find(f => x < this.wire(f)) ?? 4)
  }
}

const bounce = (v, to, dt) => {           // a spring with a little overshoot
  const w = 18.5, z = 0.78
  for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) { const d = Math.min(0.008, left); v.v += (-2 * z * w * v.v - w * w * (v.x - to)) * d; v.x += v.v * d }
  return v.x
}

export class Neck {
  /** state: target (cue), heard (spot), sounding (spots), plucked (time on the audio clock) */
  constructor({ hand = true, names = false, mastery = null, onTouch = null, cls = '' } = {}) {
    Object.assign(this, { hand, names, mastery, onTouch, target: null, heard: null, sounding: [], plucked: -100 })
    this.fingers = {}; this.changedAt = 0; this.last = 0; this.wonAt = -9; this.won = []; this.heardAt = 0
    this.wood = canvas('.wood', (c, w, hh) => this.drawWood(c, new Layout(w, hh, hand)))
    this.live = canvas('.live', (c, w, hh, t) => this.draw(c, new Layout(w, hh, hand), t), { moving: true })
    this.el = h('div.neck' + cls, { role: 'img', label: tr('吉他指板', 'Guitar neck') }, this.wood, this.live)
    if (onTouch) {
      this.live.style.cursor = 'pointer'
      this.live.onpointerdown = e => { e.preventDefault(); const l = new Layout(this.live.clientWidth, this.live.clientHeight, hand); this.byHead = l.fx(e.offsetX) < l.nut; onTouch(l.nearest(e.offsetX, e.offsetY)) }
    }
  }
  set(state) {
    if ('target' in state && state.target !== this.target) { this.changedAt = performance.now() / 1000; this.el.setAttribute('aria-label', state.target ? describe(state.target) : tr('吉他指板', 'Guitar neck')) }
    if ('heard' in state && state.heard !== this.heard) this.heardAt = performance.now() / 1000
    Object.assign(this, state)
  }
  /** Played right: stars fly from the very fingertip. */
  cheer(spots) { this.won = spots; this.wonAt = performance.now() / 1000 }

  drawWood(c, l) {
    const { w, hh } = l, u = view.u, r = u * 14
    const rect = (x0, x1, y0, y1) => { const a = l.fx(x0), b = l.fx(x1), p = l.fy(y0), q = l.fy(y1); return [Math.min(a, b), Math.min(p, q), Math.abs(b - a), Math.abs(q - p)] }
    c.fillStyle = l.thinOnTop ? grad(c, 0, hh, 0, 0, '#FFF6E3', '#F4DDB8') : grad(c, 0, 0, 0, hh, '#FFF6E3', '#F4DDB8'); c.fillRect(0, 0, w, hh)
    // Spruce top with rosette and sound hole
    const [bx, by, bw, bh] = rect(l.end - r, w + r, 0, l.margin * 2 + l.neckHeight), rnd = random(11), between = (a, b) => a + rnd() * (b - a)
    c.save(); c.beginPath(); rr(c, bx, by, bw, bh, r); c.clip()
    c.fillStyle = grad(c, 0, 0, 0, hh, '#F3C98B', '#DFA25E'); c.fillRect(bx, by, bw, bh)
    for (let i = 0; i < 26; i++) { const y = between(by, by + bh); line(c, [[bx, y], [bx + bw, y + between(-3, 3)]], 'rgba(185,122,62,.18)', 1) }
    const cy = l.fy(l.margin + l.neckHeight / 2), hole = l.neckHeight * 0.47
    for (const [k, col] of [[1.2, INK.wood], [1.15, '#F7DDA9'], [1.1, mix(INK.coral, INK.wood, 0.35)], [1.05, '#F7DDA9'], [1, INK.woodDark]]) oval(c, l.pluckX - hole * k, cy - hole * k, hole * k * 2, hole * k * 2, col)
    c.restore()
    // Headstock side
    box(c, ...rect(-r, l.nut, l.margin * 0.2, l.margin * 1.8 + l.neckHeight), r, grad(c, 0, 0, 0, hh, '#8A5638', '#6C3F2A'))
    // Rosewood
    const [nx, ny, nw, nh] = rect(l.nut, l.end, l.margin, l.margin + l.neckHeight)
    c.fillStyle = '#C58B55'; c.fillRect(nx, ny - 4 * u, nw, nh + 8 * u)
    c.save(); c.beginPath(); c.rect(nx, ny, nw, nh); c.clip()
    c.fillStyle = grad(c, 0, ny, 0, ny + nh, '#5B382B', '#3B221B'); c.fillRect(nx, ny, nw, nh)
    const grain = random(5), g = (a, b) => a + grain() * (b - a)
    for (let i = 0; i < 44; i++) {
      const y = g(ny, ny + nh), x = g(nx - 40, nx + nw), len = g(40, 260)
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len / 2, y + g(-5, 5), x + len, y + g(-3, 3)); c.strokeStyle = grain() < 0.5 ? 'rgba(42,22,16,.35)' : 'rgba(122,78,59,.35)'; c.lineWidth = 1; c.stroke()
    }
    const d = l.gap * 0.62, cx = l.fx((l.wire(2) + l.wire(3)) / 2)                      // pearl inlay at fret three
    oval(c, cx - d / 2, cy - d / 2, d, d, grad(c, cx - d, cy - d, cx + d, cy + d, '#ffffff', '#D9E7EA', '#F6E3EC'))
    c.restore()
    for (let f = 1; f <= 4; f++) {
      const x = l.fx(l.wire(f)), t = 4.4 * u
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x - t / 2 + 1.5 * u, ny, t, nh)
      c.fillStyle = grad(c, x - t / 2, 0, x + t / 2, 0, '#9C9A94', '#F4F1E8', '#8D8A83'); c.fillRect(x - t / 2, ny, t, nh)
    }
    const x = l.fx(l.nut), t = 9 * u
    box(c, x - t / 2, ny - 5 * u, t, nh + 10 * u, 3 * u, grad(c, x - t / 2, 0, x + t / 2, 0, INK.bone, '#E2CFA6'))
  }

  draw(c, l, t) {
    const dt = Math.max(0, t - this.last); this.last = t
    const u = view.u, cue = this.target
    this.drawStrings(c, l, hub.now() - this.plucked)
    if (this.mastery) this.drawHeat(c, l)
    if (this.names || cue) this.drawNames(c, l)
    if (cue) for (const s of cue.spots) if (s.fret) {
      const p = l.point(s, cue.spots), size = l.gap * 1.5, k = calm() ? 0 : 1 - (1 - t / 1.1 % 1) ** 2
      const big = size * (0.9 + 0.45 * k)
      oval(c, p.x - big / 2, p.y - big / 2, big, big, alpha(FINGER[s.finger], 0.35 * (1 - k)))
      oval(c, p.x - size / 2, p.y - size / 2, size, size, alpha(FINGER[s.finger], 0.55))
    }
    if (this.hand) this.drawFingers(c, l, dt)
    if (cue) this.drawPluck(c, l, t - this.changedAt)
    if (this.heard) this.drawHeard(c, l, t)
    if (t - this.wonAt < 0.75) for (const s of this.won) {
      const p = l.point(s, this.won), x = s.fret ? p.x : l.pluckX
      drawSparkle(c, x, p.y, l.gap * (this.won.length > 1 ? 2.6 : 4.4), t - this.wonAt, s.finger ? FINGER[s.finger] : INK.sun)
    }
  }
  /** Where the sound came from, and an arrow from there to where it should be: this has to be clear without reading a word.
   *  An open string is marked over the sound hole, where it was plucked, a little beside the place to pluck so that neither hides the other. */
  drawHeard(c, l, t) {
    const s = this.heard, want = this.target?.spot, u = view.u, p = l.point(s), d = l.gap * 1.25, open = want && !want.fret
    const x = s.fret ? p.x : this.byHead ? l.fx(l.nut * 1.25) : l.fx(l.w * 0.875 - Math.min(l.gap * 2.2, l.w * 0.11))
    if (want) {
      const q = l.point(want), to = [open ? l.pluckX : q.x, q.y], far = Math.hypot(to[0] - x, to[1] - p.y)
      const z = Math.max(0.7, Math.min(1, far / (l.gap * 5))), stop = l.gap * 0.6 + 12.5 * u * z          // a short arrow is a slim one, and it never covers its goal
      if (far > d / 2 + stop + l.gap * 0.1) {                                                              // right next to each other there is no room for one
        const nx = (to[0] - x) / far, ny = (to[1] - p.y) / far, side = l.thinOnTop ? 1 : -1, bend = Math.min(l.gap * 1.5, far * 0.32 * z * z) * side * Math.abs(nx)
        const a = [x + nx * d * 0.5, p.y + ny * d * 0.5], b = [to[0] - nx * stop, to[1] - ny * stop + bend * 0.25], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + bend]
        const at = k => [0, 1].map(i => (1 - k) ** 2 * a[i] + 2 * k * (1 - k) * m[i] + k * k * b[i]), grown = calm() ? 1 : Math.min(1, (t - this.heardAt) / 0.35), end = at(grown), before = at(Math.max(0, grown - 0.08)), way = Math.atan2(end[1] - before[1], end[0] - before[0])
        const shaft = Array.from({ length: 21 }, (_, i) => at(grown * i / 20)), head = (r, col) => { c.save(); c.translate(...end); c.rotate(way); c.beginPath(); c.moveTo(r, 0); c.lineTo(-r * 0.7, -r * 0.85); c.lineTo(-r * 0.7, r * 0.85); c.closePath(); c.fillStyle = col; c.strokeStyle = col; c.lineJoin = 'round'; c.lineWidth = r * 0.35; c.fill(); c.stroke(); c.restore() }
        line(c, shaft, INK.text, 10 * u * z); head(12.5 * u * z, INK.text)
        line(c, shaft, '#FFE08A', 5.5 * u * z); head(8.5 * u * z, '#FFE08A')
      }
    }
    oval(c, x - d / 2, p.y - d / 2, d, d, 'rgba(255,255,255,.94)')
    c.save(); c.setLineDash([5 * u, 4 * u]); c.beginPath(); c.arc(x, p.y, d / 2 - 1.5 * u, 0, 7); c.strokeStyle = INK.text; c.lineWidth = 3 * u; c.lineCap = 'butt'; c.stroke(); c.restore()
    write(c, letterOf(s.midi), x, p.y, d * 0.46, INK.text)
  }

  drawStrings(c, l, t) {
    const u = view.u, wanted = new Set(this.target?.spots.map(s => s.string))
    for (let s = 1; s <= 6; s++) {
      const y = l.y(s), thick = THICK[s] * u * 0.9, hit = t < 1.5 && this.sounding.find(q => q.string === s)
      const from = l.fx(hit && hit.fret > 0 ? l.press(hit.fret) : l.nut), to = l.fx(l.w), pts = [[l.fx(0), y]]
      if (hit) {
        const amp = 4.6 * u * Math.exp(-t * 3.4) * Math.sin(t * 68)
        pts.push([from, y])
        for (let i = 1; i <= 28; i++) pts.push([from + (to - from) * i / 28, y + amp * Math.sin(i / 28 * Math.PI)])
      } else pts.push([to, y])
      const path = (dy, color, width) => line(c, pts.map(p => [p[0], p[1] + dy]), color, width, 'butt')
      if (wanted.has(s)) path(0, alpha(INK.sun, 0.5), thick + 7 * u)
      path(3 * u, 'rgba(0,0,0,.28)', thick)
      path(0, s >= 4 ? '#C79A5B' : '#E9E6DE', thick)
      if (s >= 4) { c.setLineDash([1.2 * u, 2 * u]); path(0, '#8D6434', thick); c.setLineDash([]) }
      path(-thick * 0.25, 'rgba(255,255,255,.4)', Math.max(0.6, thick * 0.25))
    }
  }
  drawNames(c, l) {
    const cue = this.target, d = Math.min(l.gap * 0.86, 26 * view.u), x = l.fx(l.nut * 0.45)
    for (let s = 1; s <= 6; s++) {
      const used = cue?.spots.some(q => q.string === s), y = l.y(s)
      oval(c, x - d / 2, y - d / 2, d, d, used ? INK.sun : alpha(INK.bone, cue ? 0.42 : 1))
      write(c, cue?.chord && !cue.pair && !used ? '✕' : String(s), x, y, d * 0.56, alpha(INK.text, used || !cue ? 1 : 0.55))
    }
  }
  drawHeat(c, l) {
    const d = l.gap * 0.84
    for (let s = 1; s <= 6; s++) for (let f = 0; f <= 4; f++) {
      const v = this.mastery(OPEN[s] + f)
      if (v === null || firstPosition(OPEN[s] + f).string !== s) continue          // B is taught on string 2, not on string 3 as well
      const p = l.point(spot(s, f)), mid = v >= 0.6 && v < 0.85
      oval(c, p.x - d / 2, p.y - d / 2, d, d, v >= 0.85 ? INK.leaf : mid ? INK.sun : INK.coral)
      write(c, letterOf(OPEN[s] + f), p.x, p.y, l.gap * 0.42, mid ? INK.text : '#fff')
    }
  }

  /** Four fingers reaching in from the edge of the neck. The one that is needed stretches to its place and shows its number. */
  drawFingers(c, l, dt) {
    const all = this.target?.spots.filter(s => s.fret > 0) ?? [], many = all.length > 1, still = calm()
    // Fingers that reach further are drawn first, so nearer fingertips stay visible.
    const at = f => all.find(s => s.finger === f), order = [1, 2, 3, 4].sort((a, b) => (at(b)?.string ?? 9) - (at(a)?.string ?? 9))
    const [fill, edge] = skin(), u = view.u
    for (const f of order) {
      const s = at(f), home = l.press(f), width = Math.min(l.fretWidth(f) * (many ? 0.33 : 0.44), l.gap * (many ? 1.08 : 1.34)) * (f === 4 ? 0.86 : 1)
      const goal = s ? l.point(s, all) : { x: l.fx(home), y: l.fy(l.hh * [0, 0.885, 0.86, 0.875, 0.91][f]) }, reached = s ? l.fx(goal.x) : home
      const want = [goal.x, goal.y, l.fx(home + (reached - home) * 0.55 + l.w * 0.012), l.fy(l.hh * 1.14)]
      const key = l.w + ' ' + l.hh
      let m = this.fingers[f]
      if (!m || m.key !== key) m = this.fingers[f] = { key, v: want.map(x => ({ x, v: 0 })), shown: s ? 1 : 0.5, width }
      const [tx, ty, bx, by] = want.map((x, i) => still ? x : bounce(m.v[i], x, dt)), ease = 1 - Math.exp(-dt * 14)
      m.shown += ((s ? 1 : 0.5) - m.shown) * ease; m.width += (width - m.width) * ease
      const W = m.width, bend = (l.lefty ? -1 : 1) * W * 0.22
      const limb = (dx, dy, color, wide) => { c.beginPath(); c.moveTo(bx + dx, by + dy); c.quadraticCurveTo((tx + bx) / 2 + bend + dx, (ty + by) / 2 + dy, tx + dx, ty + dy); c.strokeStyle = color; c.lineWidth = wide; c.lineCap = 'round'; c.stroke() }
      limb(3 * u, 4 * u, 'rgba(0,0,0,.07)', W + 9 * u); limb(3 * u, 4 * u, 'rgba(0,0,0,.12)', W + 3 * u)
      limb(0, 0, edge, W + 3.4 * u); limb(0, 0, fill, W); limb(-W * 0.24, 0, 'rgba(255,255,255,.25)', W * 0.22)
      drawBadge(c, tx, ty, s ? (many ? Math.min(l.gap * 0.9, W * 1.12) : W * 0.84) : W * 0.62, f, FINGER[f], m.shown)
    }
  }

  /** Shows the other hand's job: which string to pluck, or how far to strum. */
  drawPluck(c, l, age) {
    const strings = this.target.spots.map(s => s.string)
    if (!strings.length) return
    if (this.target.pair) return this.drawPinch(c, l, age)
    const hi = Math.max(...strings), lo = Math.min(...strings), single = hi === lo, u = view.u
    const a = l.y(hi), b = l.y(lo), dir = l.thinOnTop ? -1 : 1, d = l.gap * (single ? 1.15 : 1.4), x = l.pluckX
    if (!single) line(c, [[x, a - dir * d * 0.2], [x, b + dir * d * 0.5]], 'rgba(255,255,255,.35)', d * 0.5)
    const half = single ? 0.55 : 0.8, q = Math.max(0, age - 0.25) / half, k = calm() ? 0 : (1 - Math.cos(Math.PI * q)) / 2
    const y = (a - dir * d * 0.42) * (1 - k) + (b + dir * d * 0.42) * k
    if (store.usesPick || this.target.chord) {
      pick(c, x - d / 2 + 1, y - d / 2 + 2.5 * u, d, d); c.fillStyle = 'rgba(0,0,0,.3)'; c.fill()
      pick(c, x - d / 2, y - d / 2, d, d); c.fillStyle = grad(c, 0, y - d / 2, 0, y + d / 2, '#FF9A5C', INK.coral); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2 * u; c.stroke()
    } else {
      // Thumb for the three thick strings, then index, middle and ring: the usual classical share-out.
      this.fingertip(c, x, y, lo >= 4 ? 0 : 4 - lo)
    }
  }
  /** The plucking finger by its name: 0 thumb, 1 index, 2 middle, 3 ring. */
  fingertip(c, x, y, f) {
    const u = view.u, text = [tr('拇指', 'thumb'), tr('食指', 'index'), tr('中指', 'mid'), tr('无名', 'ring')][f], size = 11 * u
    c.font = `900 ${size}px sans-serif`
    const w = c.measureText(text).width + 16 * u, t = size + 11 * u
    box(c, x - w / 2 + 1, y - t / 2 + 2.5 * u, w, t, t, 'rgba(0,0,0,.3)'); box(c, x - w / 2, y - t / 2, w, t, t, skin()[0])
    c.beginPath(); rr(c, x - w / 2, y - t / 2, w, t, t); c.strokeStyle = skin()[1]; c.lineWidth = 2; c.stroke()
    write(c, text, x, y, size, skin()[0] === '#8F5E3F' ? '#fff' : INK.text)
  }
  /** Two strings at once: the thumb pushes the thick one away while a finger pulls the thin one, toward each other. */
  drawPinch(c, l, age) {
    const [low, high] = this.target.spots, u = view.u, a = l.y(low.string), b = l.y(high.string), way = Math.sign(b - a), x = l.pluckX
    const q = Math.max(0, age - 0.25) / 0.55, k = calm() ? 0 : (1 - Math.cos(Math.PI * q)) / 2, far = l.gap * (0.55 - 0.45 * k), f = high.string >= 4 ? 1 : 4 - high.string
    line(c, [[x, a], [x, b]], 'rgba(255,255,255,.5)', 5 * u)
    for (const y of [a, b]) oval(c, x - 5 * u, y - 5 * u, 10 * u, 10 * u, '#fff')
    this.fingertip(c, x, a - way * far, 0); this.fingertip(c, x, b + way * far, f)
  }
}
