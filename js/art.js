// Bobo, the landscapes, the song covers and the celebrations, all drawn in code. Port of Views/Theme.swift and SongsView.swift.
import { INK, mix, alpha, canvas, calm, h, px, FONT, animate } from './ui.js'
import { random } from './synth.js'
import { store } from './store.js'
import { findHat } from './hats.js'

const TAU = Math.PI * 2
export const oval = (c, x, y, w, hh, fill) => { c.beginPath(); c.ellipse(x + w / 2, y + hh / 2, Math.max(0, w / 2), Math.max(0, hh / 2), 0, 0, TAU); c.fillStyle = fill; c.fill() }
export const box = (c, x, y, w, hh, r, fill) => { c.beginPath(); rr(c, x, y, w, hh, r); c.fillStyle = fill; c.fill() }
export function rr(c, x, y, w, hh, r) {
  r = Math.max(0, Math.min(r, w / 2, hh / 2))
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath()
}
export function line(c, pts, color, width, cap = 'round') {
  c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = cap; c.lineJoin = 'round'; c.stroke()
}
export function curve(c, x0, y0, cx, cy, x1, y1, width, color) { c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.stroke() }
export function grad(c, x0, y0, x1, y1, ...stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)); return g }
export const write = (c, text, x, y, size, color, weight = 900, align = 'center') => { c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(text, x, y + size * 0.04) }

/** A rounded triangle standing on its tip: a guitar pick. */
export function pick(c, x, y, w, hh) {
  const p = (a, b) => [x + a * w, y + b * hh]
  c.beginPath(); c.moveTo(...p(0.5, 0))
  c.bezierCurveTo(...p(0.76, 0), ...p(0.98, 0.04), ...p(1, 0.2))
  c.bezierCurveTo(...p(1.02, 0.42), ...p(0.78, 0.8), ...p(0.61, 0.95))
  c.bezierCurveTo(...p(0.55, 1.015), ...p(0.45, 1.015), ...p(0.39, 0.95))
  c.bezierCurveTo(...p(0.22, 0.8), ...p(-0.02, 0.42), ...p(0, 0.2))
  c.bezierCurveTo(...p(0.02, 0.04), ...p(0.24, 0), ...p(0.5, 0))
  c.closePath()
}

// Bobo. Moods: idle, listening, happy, thinking, sleepy

export function drawBobo(c, cx, cy, size, mood, time, hat = findHat(store.hat)) {
  const k = size / 100, happy = mood === 'happy'
  const bounce = happy ? Math.abs(Math.sin(time * 6)) * 12 : Math.sin(time * 2.2) * 1.6
  const tilt = mood === 'thinking' ? 7 : mood === 'listening' ? Math.sin(time * 2.4) * 5 : Math.sin(time * 1.3) * 2
  const squash = happy ? 1 - 0.05 * Math.cos(time * 12) : 1 + 0.012 * Math.sin(time * 2.2)
  c.save()
  // The shadow on the ground stays put while Bobo bounces.
  oval(c, cx - 26 * k, cy + 57 * k, 52 * k, 9 * k, `rgba(0,0,0,${0.16 - bounce * 0.004})`)
  c.translate(cx, cy - bounce * k); c.rotate(tilt * Math.PI / 180); c.scale(k / squash, k * squash)

  const outline = '#C23B2C'
  for (const x of [-9, 9]) { line(c, [[x, 38], [x * 1.25, 56]], outline, 6); oval(c, x * 1.25 - (x < 0 ? 11 : 5), 52, 16, 9, INK.text) }
  const wave = happy ? -34 - 9 * Math.sin(time * 12) : mood === 'thinking' ? -8 : 12 + 3 * Math.sin(time * 2.2)
  for (const s of [-1, 1]) { curve(c, s * 42, -4, s * 58, 4, s * 60, wave, 6, outline); oval(c, s * 60 - 6, wave - 6, 12, 12, '#FFE3D3') }
  pick(c, -50.5, -50.5, 101, 101); c.fillStyle = outline; c.fill()
  c.save()
  pick(c, -48, -48, 96, 96); c.fillStyle = grad(c, -20, -50, 20, 50, '#FF9A5C', '#FF6250'); c.fill(); c.clip()
  // Tortoise-shell swirls and a glossy edge
  for (const [x, y, w] of [[-34, 20, 30], [18, -52, 40], [24, 14, 26]]) oval(c, x, y, w, w * 0.6, 'rgba(255,208,138,.28)')
  oval(c, -44, -46, 52, 24, 'rgba(255,255,255,.28)')
  c.restore()
  // Face
  const closed = time % 3.7 < 0.13 || mood === 'sleepy'
  for (const x of [-16, 16]) {
    if (closed || happy) curve(c, x - 7, -14, x, happy ? -25 : -7, x + 7, -14, 4, INK.text)
    else {
      oval(c, x - 10, -27, 20, 24, '#fff')
      const look = mood === 'thinking' ? 3 : Math.sin(time * 0.7) * 2, up = mood === 'thinking' ? -4 : 0
      oval(c, x - 6 + look, -21 + up, 12, 14, INK.text); oval(c, x - 3.5 + look, -19 + up, 5, 5, '#fff')
    }
    oval(c, x * 1.75 - 7, -3, 14, 8, 'rgba(255,194,168,.75)')
  }
  if (happy) { c.beginPath(); c.moveTo(-11, 0); c.quadraticCurveTo(0, 24, 11, 0); c.closePath(); c.fillStyle = '#8E1F2B'; c.fill(); oval(c, -5, 6, 10, 6, '#FF8C8C') }
  else if (mood === 'thinking') line(c, [[-5, 6], [6, 4]], INK.text, 3.5)
  else if (mood === 'sleepy') oval(c, -4, 1, 8, 9, '#8E1F2B')
  else curve(c, -8, 2, 0, 12, 8, 2, 3.5, INK.text)
  if (mood === 'listening') {
    c.beginPath(); c.arc(0, -14, 47, 195 * Math.PI / 180, 345 * Math.PI / 180); c.strokeStyle = INK.text; c.lineWidth = 6; c.lineCap = 'round'; c.stroke()
    for (const s of [-1, 1]) { box(c, s * 47 - 8, -26, 16, 26, 7, INK.sky); box(c, s * 47 - 4, -21, 8, 16, 4, 'rgba(255,255,255,.5)') }
  }
  hat?.draw(c)
  c.restore()
}
/** Bobo as an element; change `el.mood` at any time. */
export function bobo(size, mood = 'idle') {
  const el = canvas('.bobo', (c, w, hh, t) => { c.translate(0, hh * 0.14); drawBobo(c, w / 2, hh / 2, w / 2, el.mood, calm() ? 1 : t, 'hat' in el ? el.hat : undefined) }, { moving: true, fps: 30 })
  el.mood = mood
  el.style.width = el.style.height = px(size * 2)          // room for a tall hat
  el.style.margin = `${px(-size * 0.65)} ${px(-size * 0.37)} ${px(-size * 0.09)}`
  return el
}

// Paper scenery

const SCENES = {
  meadow: ['#9EDBF2', '#FFF1CF', '#A9DCA0', '#79C585', '#4FAE76', '#FF8FA3'], brook: ['#86D3E8', '#E9F8E4', '#93D6BE', '#5DBFA6', '#3AA491', '#FFD45E'],
  woods: ['#F7C98B', '#FFEFD0', '#D9B26A', '#B98A4B', '#7E9A52', '#E8743B'], seaside: ['#7CC7F0', '#FDEBD2', '#6FC3DA', '#3FA6CB', '#F6D79B', '#FF7D66'],
  desert: ['#FF9E7A', '#FFE0AE', '#F0A36B', '#DD7F55', '#BC5E48', '#4F9D7E'], night: ['#23255A', '#7A5AA6', '#4A4590', '#373377', '#262457', '#FFE28A'],
  peak: ['#5E8FD6', '#E6EDFF', '#AFC6EC', '#7C9BD6', '#5673B4', '#FFFFFF'],
}
const SEEDS = Object.fromEntries(Object.keys(SCENES).map((k, i) => [k, i]))
export const sceneInk = s => SCENES[s][4]

function ridge(x, layer, hh) {
  const n = x / hh, s = Math.sin
  return layer === 0 ? hh * (0.52 + 0.055 * s(n * 2.1 + 0.4) + 0.03 * s(n * 5.3)) : layer === 1 ? hh * (0.66 + 0.05 * s(n * 1.7 + 2) + 0.025 * s(n * 4.1 + 1)) : hh * (0.82 + 0.035 * s(n * 1.4 + 4) + 0.018 * s(n * 3.7))
}
const shade = (c, color, blur, dy, d) => { c.shadowColor = color; c.shadowBlur = blur * 2 * d; c.shadowOffsetY = dy * d }

const cloud = (c, x, y, q) => {
  c.beginPath(); rr(c, x, y, q, q * 0.26, q * 0.13)
  for (const [dx, dy, z] of [[0.32, 0.02, 0.16], [0.6, -0.02, 0.2]]) { c.moveTo(x + q * (dx + z), y + q * dy); c.arc(x + q * dx, y + q * dy, q * z, 0, TAU) }
  c.fillStyle = 'rgba(255,255,255,.88)'; c.fill()
}
/** The sun of a scene, or its moon and stars */
function drawLight(c, w, hh, scene) {
  const x = w * 0.74, y = hh * 0.19, r = hh * 0.09
  if (scene === 'night') {
    const rnd = random(SEEDS.night + 99), between = (p, q) => p + rnd() * (q - p)
    for (let i = 0; i < 60; i++) { const q = between(0.6, 2.2) * hh / 390; oval(c, between(0, w), between(0, hh * 0.5), q, q, `rgba(255,255,255,${between(0.4, 1)})`) }
    c.beginPath(); c.arc(x, y, r, 0.35, 5.0); c.quadraticCurveTo(x - r * 0.35, y + r * 0.05, x + r * Math.cos(0.35), y + r * Math.sin(0.35)); c.fillStyle = '#FFF0B8'; c.fill()          // a crescent moon
  } else { oval(c, x - r * 1.55, y - r * 1.55, r * 3.1, r * 3.1, 'rgba(255,255,255,.22)'); oval(c, x - r, y - r, 2 * r, 2 * r, scene === 'desert' ? '#FFF1C4' : '#FFE08A') }
}
/** A still sky for the pages; `other` and `t` blend it into the next one, for the map, whose clouds move by themselves. */
export function drawSky(c, w, hh, scene, { other = scene, t = 0, clouds = true } = {}) {
  const k = SCENES[scene], o = SCENES[other], d = c.getTransform().a
  const between2 = i => mix(mix(k[i], o[i], t), '#ffffff', scene === other || other === 'night' || scene === 'night' ? 0 : Math.round(9 * Math.sin(Math.PI * t)) / 30)          // blue and orange must not meet in grey
  c.fillStyle = grad(c, 0, 0, 0, hh, between2(0), [0.62, between2(1)], between2(1)); c.fillRect(0, 0, w, hh)
  if (scene === other || t === 0) drawLight(c, w, hh, scene)
  else { c.save(); c.globalAlpha = 1 - t; drawLight(c, w, hh, scene); c.globalAlpha = t; drawLight(c, w, hh, other); c.restore() }
  if (!clouds || scene === 'night') return
  const rnd = random(SEEDS[scene] + 99), between = (p, q) => p + rnd() * (q - p)
  c.save(); shade(c, 'rgba(0,0,0,.08)', 4, 3, d)
  for (let i = 0; i < 4; i++) { const x = w * (0.08 + 0.26 * i) + between(-20, 20), y = hh * between(0.09, 0.3); cloud(c, x, y, hh * between(0.2, 0.32)) }
  c.restore()
}
/** The sky behind the map. It moves slower than the ground, its clouds drift, and it turns into the next one on the way. sky.at(scroll, [scene, scene, share]) */
export function travellingSky(w, hh) {
  const n = 7, rnd = random(41), span = Math.max(w, hh * 1.3) * 1.35, big = Math.min(hh, w * 0.8), el = h('div.travel'), back = canvas('.fillsky', (c, cw, ch) => drawSky(c, cw, ch, place[0], { other: place[1], t: place[2], clouds: false }), { sharp: 1.5 })
  let place = ['meadow', 'meadow', 0], scroll = 0
  const drops = Array.from({ length: n }, (_, i) => {
    const q = big * (0.15 + 0.17 * rnd()), depth = 0.1 + 0.5 * q / big, d = Math.min(2, devicePixelRatio || 1), e = h('canvas.cloud', { width: Math.round((q + 16) * d), height: Math.round((q * 0.56 + 16) * d), style: { width: q + 16 + 'px', height: q * 0.56 + 16 + 'px', top: hh * (0.06 + 0.3 * rnd()) + 'px' } }), g = e.getContext('2d')
    g.scale(d, d); shade(g, 'rgba(0,0,0,.08)', 4, 3, d); cloud(g, 8, 8 + q * 0.23, q)
    return { e, q, x: span * (i + 0.6 * rnd()) / n, depth, speed: hh * 0.011 * (0.6 + 0.8 * depth) }
  })
  el.append(back, h('div.clouds', drops.map(o => o.e)))
  animate(el, t => { for (const o of drops) { const x = ((o.x + (calm() ? 0 : t * o.speed) - scroll * o.depth) % span + span) % span - o.q - 16; o.e.style.transform = `translate3d(${x.toFixed(1)}px,0,0)` } })
  el.at = (s, next) => {
    scroll = s
    if (next.every((v, i) => v === place[i])) return
    place = next; back.paint(); el.lastChild.style.opacity = 1 - 0.75 * ((next[0] === 'night') * (1 - next[2]) + (next[1] === 'night') * next[2])
  }
  return el
}

/** `start` says where this piece begins along the long journey, so the hills line up with the neighbouring pieces. */
export function drawScene(c, w, hh, scene, { start = 0, before = scene, after = scene, sky = true } = {}) {
  const k = SCENES[scene], b = SCENES[before], a = SCENES[after], d = c.getTransform().a
  const across = i => grad(c, 0, 0, w, 0, [0, mix(b[i], k[i], 0.5)], [0.16, k[i]], [0.84, k[i]], [1, mix(k[i], a[i], 0.5)])
  if (sky) drawSky(c, w, hh, scene)
  const deco = random(SEEDS[scene] * 7919 + 3)
  for (let layer = 0; layer < 3; layer++) {
    c.save(); shade(c, 'rgba(0,0,0,.13)', 7, -3, d)
    c.beginPath(); c.moveTo(-9, hh + 9)
    for (let x = -9; x <= w + 12; x += 6) c.lineTo(x, ridge(start + x, layer, hh))
    c.lineTo(w + 9, hh + 9); c.closePath(); c.fillStyle = across(2 + layer); c.fill(); c.restore()
    decorate(c, w, hh, scene, layer, k, deco, start)
  }
}
function decorate(c, w, hh, scene, layer, k, rnd, start) {
  const n = Math.floor(w / hh * [5, 5, 9][layer]), one = a => a[Math.floor(rnd() * a.length)], [, , , mid, near, accent] = k
  for (let i = 0; i < n; i++) {
    const x = w * (0.03 + 0.94 * rnd()), y = ridge(start + x, layer, hh), z = hh * [0.05, 0.085, 0.05][layer] * (0.75 + 0.55 * rnd()), leaf = layer === 0 ? mid : near
    const trunk = color => { c.fillStyle = color; c.fillRect(x - z * 0.06, y - z * 0.5, z * 0.12, z * 0.6) }
    if (layer < 2 && scene === 'meadow') { trunk('#8A5B3C'); oval(c, x - z * 0.42, y - z * 1.3, z * 0.84, z * 0.95, leaf); oval(c, x - z * 0.3, y - z * 1.22, z * 0.4, z * 0.4, 'rgba(255,255,255,.14)') }
    else if (layer < 2 && scene === 'brook' || layer === 1 && scene === 'peak') { trunk('#8A5B3C'); pine(c, x, y, z, leaf) }
    else if (layer < 2 && scene === 'woods') { trunk('#6B4226'); oval(c, x - z * 0.4, y - z * 1.35, z * 0.8, z * 1.05, one(['#E8743B', '#F2A63B', '#C9512F', '#9CA34A'])) }
    else if (layer < 2 && scene === 'seaside') curve(c, x, y + z * 0.7, x + z / 2, y + z * 0.4, x + z, y + z * 0.7, hh * 0.006, 'rgba(255,255,255,.6)')
    else if (layer < 2 && scene === 'desert') {
      box(c, x - z * 0.12, y - z * 1.1, z * 0.24, z * 1.2, z * 0.12, accent)
      for (const s of [-1, 1]) line(c, [[x, y - z * 0.45], [x + s * z * 0.3, y - z * 0.45], [x + s * z * 0.3, y - z * 0.8]], accent, z * 0.17)
    }
    else if (layer < 2 && scene === 'night') pine(c, x, y, z, leaf)
    else if (layer === 0 && scene === 'peak') {
      poly(c, [[x - z * 2.2, y + z], [x, y - z * 3], [x + z * 2.2, y + z]], mix(mid, '#ffffff', 0.18))
      poly(c, [[x - z * 0.66, y - z * 1.8], [x, y - z * 3], [x + z * 0.66, y - z * 1.8], [x + z * 0.25, y - z * 1.55], [x, y - z * 1.9], [x - z * 0.3, y - z * 1.5]], '#fff')
    }
    else if (scene === 'night') oval(c, x, y + z * 0.8, z * 0.16, z * 0.16, alpha(accent, 0.9))
    else if (scene === 'seaside') oval(c, x, y + z, z * 0.4, z * 0.26, alpha(one([INK.coral, '#ffffff', '#E7B765']), 0.85))
    else if (scene === 'desert') oval(c, x, y + z, z * 0.7, z * 0.3, mix(near, '#000000', 0.14))
    else flower(c, x, y + z * (0.6 + 1.2 * rnd()), z * 0.156, one([accent, '#ffffff', INK.sun]))
  }
}
function flower(c, x, y, r, petal) {
  for (let q = 0; q < 5; q++) { const t = q * TAU / 5; oval(c, x + Math.cos(t) * r - r * 0.83, y + Math.sin(t) * r - r * 0.83, r * 1.66, r * 1.66, petal) }
  oval(c, x - r * 0.67, y - r * 0.67, r * 1.34, r * 1.34, petal === INK.sun ? '#fff' : INK.sun)
}
function pine(c, x, y, z, color) {
  for (let i = 0; i < 3; i++) { const w = z * (0.85 - 0.18 * i), top = y - z * (0.75 + 0.36 * i); poly(c, [[x, top - z * 0.25], [x + w / 2, top + z * 0.4], [x - w / 2, top + z * 0.4]], i === 1 ? mix(color, '#ffffff', 0.07) : color) }
}
export const poly = (c, pts, fill) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = fill; c.fill() }
export const scenery = scene => canvas('.scenery', (c, w, hh) => drawScene(c, w, hh, scene), { sharp: 1.5 })

// Celebration

export function confetti() {
  const colors = [INK.coral, INK.sun, INK.leaf, INK.sky, '#ffffff'], r = (a, b) => a + Math.random() * (b - a)
  const bits = Array.from({ length: 90 }, (_, i) => ({ x: Math.random(), speed: r(0.22, 0.5), sway: r(0, 6), spin: r(1, 6), size: r(7, 14), color: colors[i % 5], delay: r(0, 1.4) }))
  let began = null
  return canvas('.over', (c, w, hh, t) => {
    if (calm()) return
    began ??= t
    for (const b of bits) {
      const q = t - began - b.delay, y = -20 + q * b.speed * hh
      if (q < 0 || y > hh + 20) continue
      c.save(); c.translate(b.x * w + Math.sin(q * 2 + b.sway) * 24, y); c.rotate(q * b.spin); c.scale(1, Math.abs(Math.cos(q * b.spin * 1.3)) * 0.9 + 0.1)
      pick(c, -b.size / 2, -b.size / 2, b.size, b.size); c.fillStyle = b.color; c.fill(); c.restore()
    }
  }, { moving: true, sharp: 1.5 })
}
/** A short burst of stars, `t` seconds after it began, inside a square of `size`. */
export function drawSparkle(c, x, y, size, t, color = INK.sun) {
  if (t < 0 || t >= 0.75) return
  const e = 1 - (1 - t / 0.75) ** 3
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + 0.2, r = e * size * (i % 2 ? 0.34 : 0.48), d = (1 - e) * size * 0.11 + 1.5
    oval(c, x + Math.cos(a) * r - d / 2, y + Math.sin(a) * r - d / 2, d, d, i % 3 ? alpha(color, 1 - e * 0.6) : `rgba(255,255,255,${1 - e * 0.6})`)
  }
  c.beginPath(); c.arc(x, y, e * size * 0.3, 0, TAU); c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - e)})`; c.lineWidth = 4 * (1 - e); c.stroke()
}
export function sparkle(size) {
  let began = -9
  const el = canvas('.sparkle', (c, w, hh, t) => drawSparkle(c, w / 2, hh / 2, w, t - began), { moving: true })
  el.style.width = el.style.height = px(size)
  el.fire = () => { began = performance.now() / 1000 }
  return el
}

/** A whole acoustic guitar, lying on its side, drawn in a 400 x 220 box. */
export function drawGuitar(c) {
  const d = c.getTransform().a, body = () => { c.beginPath(); c.moveTo(212, 110); c.bezierCurveTo(210, 60, 250, 42, 282, 54); c.bezierCurveTo(318, 66, 392, 0, 392, 110); c.bezierCurveTo(392, 220, 318, 154, 282, 166); c.bezierCurveTo(250, 178, 210, 160, 212, 110); c.closePath() }
  c.save(); shade(c, 'rgba(0,0,0,.25)', 6, 5, Math.abs(d) || 1); body(); c.fillStyle = '#8A4B2B'; c.fill(); c.restore()
  body(); c.fillStyle = grad(c, 260, 30, 330, 200, '#F9D08F', '#E59F52'); c.fill(); c.strokeStyle = '#7B3F22'; c.lineWidth = 5; c.stroke()
  for (const [r, col] of [[29, '#B85C38'], [26, '#FFE2AE'], [23, INK.woodDark]]) oval(c, 262 - r, 110 - r, 2 * r, 2 * r, col)
  box(c, 338, 84, 12, 52, 4, INK.wood); box(c, 60, 97, 186, 26, 3, '#4B2E25')
  c.fillStyle = '#D8D3C8'; for (let i = 1; i <= 11; i++) c.fillRect(62 + 170 * (1 - 2 ** (-i / 9)) / (1 - 2 ** (-11 / 9)), 97, 2, 26)
  c.beginPath(); c.moveTo(62, 95); c.lineTo(10, 86); c.quadraticCurveTo(-2, 110, 10, 134); c.lineTo(62, 125); c.closePath(); c.fillStyle = '#7B3F22'; c.fill()
  for (let i = 0; i < 3; i++) for (const y of [80, 132]) box(c, 16 + i * 15, y, 9, 9, 3, '#A9A196')
  for (let i = 0; i < 6; i++) line(c, [[20 + (i % 3) * 15, 101 + i * 3.6], [344, 98 + i * 4.8]], 'rgba(255,255,255,.75)', 0.7 + (5 - i) * 0.14, 'butt')
}

// Skin tones and the open hand with numbered fingers

export const SKINS = [['#FFE0CC', '#E0A588'], ['#F9CDA8', '#D1946A'], ['#D9A06F', '#A56F43'], ['#8F5E3F', '#5E3A24']]
export const skin = () => SKINS[Math.min(3, Math.max(0, store.skin))]
// finger, base, tip, width; the palm faces you, so the thumb of a left hand is on the left
export const BONES = [[1, 72, 140, 58, 50, 31], [2, 104, 134, 103, 28, 32], [3, 136, 138, 148, 46, 31], [4, 163, 152, 190, 84, 27]]
/** Drawn in a 220 x 250 box. `lit` fingers are coloured; `shake` maps a finger to a sideways nudge. */
export function drawHand(c, colorOf, lit, shake = {}) {
  const [fill, edge] = skin(), flip = store.lefty, X = x => flip ? 220 - x : x
  const palm = () => { c.beginPath(); c.moveTo(X(60), 136); c.quadraticCurveTo(X(120), 116, X(176), 150); c.quadraticCurveTo(X(180), 215, X(150), 250); c.lineTo(X(84), 250); c.quadraticCurveTo(X(48), 190, X(60), 136); c.closePath() }
  const thumb = (w, col) => curve(c, X(78), 212, X(34), 186, X(22), 138, w, col)
  thumb(39, edge); palm(); c.strokeStyle = edge; c.lineWidth = 6; c.lineJoin = 'round'; c.stroke()
  for (const [, a, b, x, y, w] of BONES) line(c, [[X(a), b], [X(x), y]], edge, w + 6)
  palm(); c.fillStyle = fill; c.fill(); thumb(33, fill)
  for (const [f, a, b, x, y, w] of BONES) line(c, [[X(a), b], [X(x), y]], lit.has(f) ? mix(colorOf(f), fill, 0.35) : fill, w)
  curve(c, X(82), 168, X(120), 190, X(160), 176, 2.5, alpha(edge, 0.55)); curve(c, X(92), 160, X(118), 200, X(96), 236, 2.5, alpha(edge, 0.55))
  for (const [f, , , x, y, w] of BONES) drawBadge(c, X(x) + (shake[f] || 0), y, w * (lit.has(f) ? 1.2 : 0.94), f, colorOf(f))
}
export function drawBadge(c, x, y, d, f, color, opacity = 1) {
  c.save(); c.globalAlpha *= opacity
  oval(c, x - d / 2, y - d / 2, d, d, color)
  c.beginPath(); c.arc(x, y, d * 0.46, 0, TAU); c.strokeStyle = f ? '#fff' : alpha(INK.text, 0.7); c.lineWidth = d * 0.08; c.stroke()
  write(c, String(f), x, y, d * 0.58, f === 0 || f === 2 ? INK.text : '#fff')
  c.restore()
}

// Paper-cut covers, one motif per song

const COVER = {
  star: ['#2B2F6B', '#6A5BB0'], lamb: ['#9ADCB2', '#4FAE76'], bee: ['#FFE07A', '#FFB224'], bun: ['#FFD9B0', '#F3A25F'], joy: ['#FF9A8B', '#FF6B57'], bell: ['#C8E6F5', '#5AA5D6'],
  band: ['#F7C65B', '#E8743B'], bridge: ['#BFD9F2', '#6C93CF'], boat: ['#9EE0EE', '#3FA6CB'], cake: ['#FFC7D9', '#FF8FA3'], tiger: ['#D8E7A0', '#7EB55A'], barn: ['#BFE8F2', '#8CCB7A'],
  jasmine: ['#BFE6D5', '#5DB39A'], sleeves: ['#B6DDB0', '#3F8F63'], rose: ['#F6D7E2', '#C77FA6'], rain: ['#BCD3EA', '#6F92C6'], frog: ['#BFEBD3', '#49B59A'], elephant: ['#FFE1B0', '#EE9F62'],
  city: ['#232A63', '#C2558F'], sunny: ['#FFE39A', '#FF9F68'], puddle: ['#A8E3F0', '#4C9BD6'], bike: ['#1E2456', '#5B4BB3'], glow: ['#2A1650', '#A23E9C'], moon: ['#1C2F5E', '#5D86C9'], bag: ['#FFD3A6', '#F27F77'], summer: ['#FFC36B', '#F0657A'], mine: ['#BFE9DC', '#23B58A'],
  train: ['#39407F', '#8069B8'], sailor: ['#A9DDF3', '#3B86C4'],
}
export const cover = picture => canvas('.cover', (c, w, hh) => {
  const k = Math.min(w, hh) / 100
  c.fillStyle = grad(c, 0, 0, 0, hh, ...COVER[picture]); c.fillRect(0, 0, w, hh)
  oval(c, w / 2 - 62 * k, hh / 2 - 40 * k, 124 * k, 124 * k, 'rgba(255,255,255,.16)')
  c.translate(w / 2, hh / 2); c.scale(k, k)
  shade(c, 'rgba(0,0,0,.22)', 3, 3, c.getTransform().a)
  motif(c, picture)
}, { sharp: 2 })

function motif(ctx, picture) {
  const D = INK.text, W = '#FFFFFF', O = (x, y, w, hh, col) => oval(ctx, x - w / 2, y - hh / 2, w, hh, col), B = (x, y, w, hh, r, col) => box(ctx, x - w / 2, y - hh / 2, w, hh, r, col)
  const P = (pts, col) => poly(ctx, pts, col), A = (x0, y0, cx, cy, x1, y1, w, col) => curve(ctx, x0, y0, cx, cy, x1, y1, w, col)
  const star = (x, y, r, col) => P(Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.5 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q] }), col)
  const eyes = (x, y, gap, r = 5) => { O(x - gap, y, r, r * 1.2, D); O(x + gap, y, r, r * 1.2, D) }
  const bloom = (x, y, r, petal, heart) => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; O(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 1.35, r * 1.35, petal) } O(x, y, r * 0.9, r * 0.9, heart) }
  const draw = {
    star() { star(0, 0, 32, '#FFD65C'); eyes(0, -1, 8); A(-6, 8, 0, 14, 6, 8, 2.5, D); star(-46, -24, 7, '#FFF3C4'); star(48, 18, 9, '#FFF3C4'); star(40, -30, 5, '#FFF3C4') },
    lamb() { for (const [x, y] of [[-18, 2], [0, -6], [16, 2], [-10, 14], [10, 14], [0, 6]]) O(x, y, 28, 28, '#FFFDF7'); B(-10, 32, 6, 16, 3, '#4A3B45'); B(10, 32, 6, 16, 3, '#4A3B45'); O(-26, -8, 24, 28, '#4A3B45'); O(-31, -10, 5, 6, W); O(-21, -10, 5, 6, W); O(-26, -22, 20, 13, '#FFFDF7') },
    bee() { O(-4, -20, 26, 34, W); O(16, -20, 24, 30, '#F2FAFF'); O(2, 6, 60, 40, '#FFD23F'); B(-2, 6, 8, 38, 4, '#3A2D2D'); B(14, 6, 8, 34, 4, '#3A2D2D'); O(-26, 4, 26, 28, '#3A2D2D'); O(-31, 0, 6, 7, W); O(-21, 0, 6, 7, W) },
    bun() { O(0, 6, 74, 52, '#B8692F'); O(0, 2, 72, 48, '#E0924A'); B(0, 2, 9, 46, 3, '#FFF3D9'); B(0, 0, 68, 9, 3, '#FFF3D9') },
    joy() { O(0, 0, 60, 60, '#FFD65C'); A(-15, -8, -9, -15, -4, -8, 3.5, D); A(4, -8, 9, -15, 15, -8, 3.5, D); A(-14, 7, 0, 24, 14, 7, 4, D); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, C = Math.cos(a), S = Math.sin(a); A(C * 37, S * 37, C * 41, S * 41, C * 45, S * 45, 5, '#FFF3C4') } },
    bell() { A(-22, -26, 0, -38, 22, -26, 7, '#2F8F63'); O(-15, -2, 38, 40, '#FFC93C'); O(17, 2, 38, 40, '#FFB224'); B(-15, 8, 30, 4, 2, '#8A5A12'); B(17, 12, 30, 4, 2, '#8A5A12'); O(-15, 12, 8, 8, '#8A5A12'); O(17, 16, 8, 8, '#8A5A12'); O(0, -26, 12, 12, '#E2473B') },
    band() { P([[-34, -8], [20, -30], [20, 26], [-34, 8]], '#FFE08A'); O(22, -2, 18, 58, '#FFD23F'); O(24, -2, 11, 42, '#C9821B'); B(-38, 0, 12, 22, 4, '#C9821B'); B(-6, 16, 7, 20, 3, '#C9821B') },
    bridge() { B(0, 14, 104, 9, 2, '#F4E9D4'); for (const x of [-24, 24]) { B(x, -2, 18, 56, 2, '#E9D7B4'); P([[x - 11, -30], [x, -45], [x + 11, -30]], '#5C7FB8'); B(x, -10, 6, 11, 3, '#5C7FB8') } A(-52, 10, -40, 6, -30, -20, 3, '#F4E9D4'); A(-18, -20, 0, 14, 18, -20, 3, '#F4E9D4'); A(30, -20, 40, 6, 52, 10, 3, '#F4E9D4'); A(-50, 32, 0, 25, 50, 32, 5, W) },
    boat() { P([[-38, 10], [38, 10], [24, 30], [-24, 30]], '#E8743B'); B(0, 10, 78, 5, 2, '#FFF3D9'); A(-6, -6, -24, 14, -34, 36, 4, '#8A5638'); O(6, -10, 22, 22, '#FFE0CC'); eyes(6, -10, 4, 3.5); P([[-7, -18], [19, -18], [6, -32]], '#E2473B'); A(-52, 36, -26, 28, 0, 36, 4, W); A(0, 36, 26, 44, 52, 36, 4, W) },
    cake() { B(0, 18, 72, 28, 6, '#FFF3D9'); B(0, -4, 52, 22, 6, '#FFB3C7'); for (const x of [-24, -8, 8, 24]) O(x, 6, 13, 12, W); for (const x of [-14, 0, 14]) { B(x, -23, 5, 18, 2, INK.sky); O(x, -36, 7, 11, '#FFD23F') } },
    tiger() { for (const [x, y] of [[-20, 0], [22, 6]]) { O(x - 13, y - 17, 13, 13, '#E8862B'); O(x + 13, y - 17, 13, 13, '#E8862B'); O(x, y, 42, 38, '#FFA63D'); O(x, y + 8, 20, 13, '#FFF3D9'); eyes(x, y - 3, 8); O(x, y + 4, 6, 4, D); A(x - 5, y - 14, x, y - 11, x + 5, y - 14, 3, '#7A3E12'); A(x - 3, y - 18, x, y - 16, x + 3, y - 18, 3, '#7A3E12') } },
    barn() { P([[-34, -4], [-22, -26], [0, -36], [22, -26], [34, -4]], '#F4E9D4'); P([[-30, -4], [-19, -23], [0, -31], [19, -23], [30, -4]], '#D8503F'); B(0, 14, 60, 38, 1, '#D8503F'); B(0, 18, 24, 30, 1, '#F4E9D4'); B(0, 19, 19, 27, 1, '#A8382B'); A(-9, 7, 0, 18, 9, 32, 2.5, '#F4E9D4'); A(9, 7, 0, 18, -9, 32, 2.5, '#F4E9D4'); B(0, -14, 11, 11, 1, '#F4E9D4') },
    jasmine() { A(-40, 36, -10, 20, 6, -4, 4, '#2F7D5D'); A(-6, 18, 16, 26, 34, 14, 4, '#2F7D5D'); O(-26, 14, 24, 11, '#3F9A72'); O(20, 32, 24, 11, '#3F9A72'); bloom(8, -12, 12, W, '#FFE28A'); bloom(36, 8, 8, '#FFFDF7', '#FFE28A'); bloom(-22, -14, 7, '#FFFDF7', '#FFE28A') },
    sleeves() { P([[-9, -20], [9, -20], [32, 38], [-32, 38]], '#1F6B47'); P([[-9, -18], [-34, 12], [-22, 20], [-5, 0]], '#2C8F60'); P([[9, -18], [34, 12], [22, 20], [5, 0]], '#2C8F60'); O(0, -30, 24, 26, '#FFE0CC'); A(-13, -30, 0, -52, 13, -30, 8, '#8A4B2B'); eyes(0, -29, 5, 3); B(0, 0, 14, 4, 2, '#FFD23F') },
    rose() { A(0, 40, 4, 20, 0, 0, 5, '#3F8F63'); O(14, 24, 20, 10, '#4FAE76'); O(0, -10, 48, 46, '#D93F62'); O(-6, -13, 34, 32, '#EE6484'); O(2, -12, 22, 20, '#FF93A8'); A(-6, -12, 2, -22, 8, -10, 3, '#D93F62') },
    rain() { for (const [x, y, w] of [[-18, -12, 34], [6, -20, 44], [26, -8, 30]]) O(x, y, w, w * 0.86, W); B(4, -2, 70, 18, 9, W); eyes(4, -10, 8); for (const [x, y] of [[-20, 22], [2, 30], [24, 22]]) { O(x, y + 3, 10, 12, INK.sky); P([[x - 4.4, y], [x, y - 11], [x + 4.4, y]], INK.sky) } },
    frog() { O(0, 34, 86, 16, '#2F8F63'); O(0, 10, 56, 42, '#69C95B'); O(-15, -14, 22, 22, '#69C95B'); O(15, -14, 22, 22, '#69C95B'); O(-15, -15, 14, 14, W); O(15, -15, 14, 14, W); eyes(0, -15, 15, 7); A(-15, 8, 0, 22, 15, 8, 4, '#2A5E33') },
    elephant() { B(-14, 28, 13, 24, 5, '#7D8FB3'); B(16, 28, 13, 24, 5, '#7D8FB3'); O(4, 6, 62, 46, '#9DB0D3'); O(-24, -8, 40, 38, '#9DB0D3'); O(-10, -8, 26, 34, '#7D8FB3'); A(-40, -4, -54, 14, -42, 30, 10, '#9DB0D3'); O(-30, -12, 5, 6, D) },
    train() { B(-6, 4, 58, 26, 7, '#E2473B'); B(18, -10, 24, 36, 4, INK.sun); B(18, -14, 13, 13, 2, '#BFE6F5'); B(-24, -16, 10, 18, 2, D); for (const [x, y, w] of [[-24, -32, 14], [-12, -40, 18], [6, -44, 12]]) O(x, y, w, w, W); for (const x of [-24, -4, 18]) { O(x, 22, 16, 16, D); O(x, 22, 7, 7, '#FFF3D9') } },
    city() { for (const [x, w, t, col] of [[-36, 20, 0, '#3A3F86'], [-13, 22, -30, '#4A4FA0'], [11, 20, -12, '#343A7C'], [34, 22, -22, '#424794']]) { box(ctx, x - w / 2, t, w, 44 - t, 3, col); for (let y = t + 7, i = 0; y < 38; y += 10) for (const d of [-4.5, 4.5]) B(x + d, y, 5, 6, 1, (i++ + w) % 3 ? '#FFD65C' : '#FFF3C4') } O(34, -38, 13, 13, '#FFF0B8') },
    sunny() { O(0, -8, 50, 50, '#FFF3C4'); O(0, -8, 40, 40, '#FFD23F'); eyes(0, -11, 7); A(-7, -3, 0, 5, 7, -3, 3, D); P([[-60, 50], [-60, 24], [-20, 14], [20, 14], [60, 24], [60, 50]], '#7CC66E'); P([[-7, 14], [7, 14], [26, 50], [-26, 50]], '#F4E9D4'); for (const [y, q] of [[21, 5], [31, 7], [43, 9]]) B(0, y, q * 0.5, q, 1, '#E8B86A') },
    puddle() { O(0, 32, 92, 20, '#2F78B8'); O(-6, 30, 60, 10, '#8CCBF0'); for (const x of [-15, 13]) { B(x, -2, 17, 44, 7, '#FFD23F'); O(x - 5, 22, 32, 17, '#FFD23F'); B(x, -21, 20, 7, 3, '#E8A200') } for (const [x, y, r] of [[-40, 6, 9], [-48, 20, 6], [40, 2, 10], [50, 18, 7], [30, -14, 6]]) O(x, y, r, r * 1.25, W) },
    bike() { O(34, -30, 22, 22, '#FFF0B8'); O(29, -33, 19, 19, '#343A80'); star(-40, -30, 5, '#FFF3C4'); star(-8, -40, 4, '#FFF3C4'); for (const x of [-26, 26]) { O(x, 18, 38, 38, '#7FF1FA'); O(x, 18, 29, 29, '#2B2F6E'); O(x, 18, 6, 6, W) } A(-26, 18, -18, 4, -10, -8, 4, '#FF8A70'); A(-10, -8, 4, -8, 18, -10, 4, '#FF8A70'); A(-10, -8, -4, 6, 0, 18, 4, '#FF8A70'); A(0, 18, 10, 4, 18, -10, 4, '#FF8A70'); A(-26, 18, -12, 18, 0, 18, 4, '#FF8A70'); A(26, 18, 22, 2, 17, -16, 4, '#FF8A70'); A(17, -17, 22, -22, 28, -18, 4, W); B(-12, -12, 16, 5, 3, W) },
    glow() { for (const [x, y, q, w, col] of [[-30, 34, -44, -26, '#7FF1FA'], [-10, 38, -12, -36, '#FFE45C'], [10, 38, 12, -36, '#7CF29A'], [30, 34, 44, -26, '#FF7BC2']]) { A(x, y, (x + q) / 2, (y + w) / 2, q, w, 15, alpha(col, 0.35)); A(x, y, (x + q) / 2, (y + w) / 2, q, w, 7, col); A(x, y, x * 1.02, y * 0.96, x + (q - x) * 0.25, y + (w - y) * 0.25, 9, '#F6F7FF') } },
    moon() { O(4, -10, 58, 58, '#FFF0B8'); O(22, -20, 50, 50, '#2E4A86'); star(38, -30, 6, '#FFF3C4'); star(-42, -26, 5, '#FFF3C4'); B(2, 26, 48, 31, 4, W); P([[-22, 11], [26, 11], [2, 30]], '#E6EDFB'); O(2, 27, 11, 11, '#FF6B57') },
    bag() { A(-13, -28, 0, -46, 13, -28, 6, '#2F5FB3'); B(0, 6, 58, 62, 18, '#4A86E8'); B(0, 20, 42, 26, 8, '#3A70CC'); B(0, 11, 42, 5, 2, '#FFD23F'); star(0, 25, 8, '#FFF3C4'); star(-14, -34, 9, '#FFE45C'); star(18, -38, 7, W); star(40, -16, 6, '#FFF3C4'); star(-42, -8, 5, '#FFF3C4') },
    summer() { O(0, 6, 54, 54, '#FFF0B8'); O(0, 6, 44, 44, '#FFD65C'); B(0, 40, 400, 52, 0, '#3E7FB8'); for (const [y, w] of [[20, 40], [28, 28], [36, 16]]) B(0, y, w, 3.5, 2, '#FFE9A8'); A(34, 40, 38, 8, 30, -18, 5, '#6B3F2C'); for (const [x, y] of [[10, -14], [18, -32], [44, -32], [52, -12]]) A(30, -19, (30 + x) / 2, y - 6, x, y, 6, '#1F6B47') },
    mine() { B(-17, -2, 7, 50, 3, W); B(23, -8, 7, 50, 3, W); P([[-20.5, -27], [26.5, -36], [26.5, -22], [-20.5, -13]], W); O(-25, 24, 24, 18, W); O(15, 18, 24, 18, W); O(38, -28, 20, 20, '#FFD23F'); eyes(38, -29, 4, 3); star(-42, -22, 6, '#FFF3C4') },
    sailor() { O(0, -30, 15, 15, '#FFF3D9'); O(0, -30, 7, 7, '#3B86C4'); B(0, 4, 8, 56, 3, '#FFF3D9'); B(0, -14, 32, 7, 3, '#FFF3D9'); A(-32, 10, -24, 36, 0, 34, 8, '#FFF3D9'); A(32, 10, 24, 36, 0, 34, 8, '#FFF3D9'); P([[-40, 14], [-32, 0], [-23, 13]], '#FFF3D9'); P([[40, 14], [32, 0], [23, 13]], '#FFF3D9') },
  }
  draw[picture]()
}
