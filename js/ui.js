// Small tools for building the pages: elements, sizes, one shared drawing clock.
import { icon } from './icons.js'

export const INK = {
  text: '#2A2A48', soft: '#6D6C8A', paper: '#FFF8EA', card: '#FFFDF7', coral: '#FF6B57', sun: '#FFB224', leaf: '#23B58A', sky: '#4A86E8',
  bone: '#FFF3D9', wood: '#4A2C22', woodDark: '#2E1A15',
}
/** By finger number: 0 open, 1 index ... 4 little finger. */
export const FINGER = [INK.bone, INK.coral, INK.sun, INK.leaf, INK.sky]
export const fingerInk = f => f === 0 || f === 2 ? INK.text : '#fff'
export const FONT = 'ui-rounded, "SF Pro Rounded", "PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif'

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const cache = new Map()
export function mix(a, b, t) {
  const k = a + b + t
  if (!cache.has(k)) { const p = rgb(a), q = rgb(b); cache.set(k, '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')) }
  return cache.get(k)
}
export const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`

/** Everything on screen grows with `u`, so a phone and a large tablet both feel right. A phone held upright gets the whole
    page turned on its side: turning the phone is then enough, even with its rotation locked. */
export const view = { u: 1, w: 0, h: 0, turned: false, tall: false }
export function measure() {
  const root = document.getElementById('app'), W = document.documentElement.clientWidth, H = window.innerHeight
  const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches       // a narrow window on a computer cannot be turned
  view.turned = touch && W < H && W < 600
  view.w = view.turned ? H : W; view.h = view.turned ? W : H
  view.tall = view.h > view.w
  view.u = Math.min(1.75, Math.max(0.7, Math.min(Math.max(view.w, view.h) / 812, Math.min(view.w, view.h) / 375)))
  root.style.width = view.w + 'px'; root.style.height = view.h + 'px'
  root.style.setProperty('--u', view.u + 'px')
  root.classList.toggle('turned', view.turned); root.classList.toggle('tall', view.tall); root.classList.toggle('short', view.h / view.u < 520)
}

/** h('div.card.big', {onclick, style: {...}, fs: 16, fw: 900}, children...) */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.'), el = document.createElement(name || 'div')
  if (classes.length) el.className = classes.join(' ')
  if (props && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null) continue
    if (k === 'style') for (const [a, b] of Object.entries(v)) { if (a.startsWith('--')) el.style.setProperty(a, b); else el.style[a] = b }
    else if (k === 'fs') el.style.fontSize = `calc(${v} * var(--u))`
    else if (k === 'fw') el.style.fontWeight = v
    else if (k === 'label') el.setAttribute('aria-label', v)
    else if (k in el) el[k] = v
    else el.setAttribute(k, v)
  }
  el.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false))
  return el
}
export const px = n => `calc(${n} * var(--u))`

/** The sign for a string that is to be plucked, drawn among the others as the neck shows them, or for two knocks. */
export function keySign(n) {
  if (n === 'knock') return h('i.key.knocks', icon('knock'), '×2')
  const at = keySign.thinOnTop?.() ? n - 1 : 6 - n
  return h('i.key', h('i', [0, 1, 2, 3, 4, 5].map(k => h('u' + (k === at ? '.this' : '')))), String(n))
}
/** Makes a button that the guitar can press as well: {pluck: string number, note: midi, strum, knock}; `rest`: not in its first seconds. */
export function keyed(el, { pluck, note, strum, knock, rest } = {}) {
  if (pluck) el.dataset.pluck = pluck
  if (note) el.dataset.note = note
  if (strum) el.dataset.strum = ''
  if (knock) el.dataset.knock = ''
  el.keyedAt = performance.now() / 1000; el.rest = rest
  if (pluck || knock) el.append(keySign(pluck || 'knock'))
  return el
}

/** A chunky button that sinks when pressed. */
export const button = (text, act, { ic, color = INK.coral, ink = '#fff', size = 18, pad = 22, label, cls = '', ...keys } = {}) =>
  keyed(h('button.chunky' + cls, { onclick: act, label, fs: size, type: 'button', style: { '--c': color, '--d': mix(color, '#000000', 0.24), '--ink': ink, '--pad': pad } }, ic ? icon(ic) : null, text ? h('span', text) : null), keys)
export const round = (ic, act, label, { color = INK.card, ink = INK.text, size = 44, ...keys } = {}) =>
  keyed(h('button.round', { onclick: act, label, fs: size * 0.46, type: 'button', style: { '--c': color, '--d': mix(color, '#000000', 0.2), '--ink': ink, '--s': size } }, icon(ic)), keys)
export const badge = (f, size) => h('span.badge', { style: { '--s': size, background: FINGER[f], color: fingerInk(f), borderColor: f ? '#fff' : alpha(INK.text, 0.7) } }, String(f))
export const starRow = (n, size) => h('span.stars', { fs: size, label: `${n}/3` }, [0, 1, 2].map(i => icon('star', { color: i < n ? INK.sun : alpha(INK.text, 0.16) })))
export const pill = (...kids) => h('div.pill', ...kids)

// One clock for everything that moves. A drawing stops by itself once its element has left the page.

const frames = new Set()
let ticking = false
function tick(ms) {
  for (const f of frames) if (!f.el.isConnected) { if (f.seen) frames.delete(f) } else { f.seen = true; f.draw(ms / 1000) }
  if (frames.size) requestAnimationFrame(tick); else ticking = false
}
export function animate(el, draw) {
  const f = { el, draw, seen: false }
  frames.add(f)
  if (!ticking) { ticking = true; requestAnimationFrame(tick) }
  return () => frames.delete(f)
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const sizes = new ResizeObserver(all => { for (const e of all) e.target.fit?.() })
/** A canvas that always has the right number of pixels. draw(ctx, width, height, seconds) works in page units. */
export function canvas(cls, draw, { moving = false, sharp = 2.5, fps = 0 } = {}) {
  const el = h('canvas' + cls), ctx = el.getContext('2d')
  let w = 0, hh = 0, last = -1
  el.paint = t => { if (!w || !hh) return; const d = el.width / w; ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, hh); draw(ctx, w, hh, t ?? performance.now() / 1000) }
  el.fit = () => {
    const a = el.clientWidth, b = el.clientHeight, d = Math.min(sharp, window.devicePixelRatio || 1)
    if (!a || !b) return
    w = a; hh = b
    if (el.width !== Math.round(a * d) || el.height !== Math.round(b * d)) { el.width = Math.round(a * d); el.height = Math.round(b * d) }
    el.paint()
  }
  sizes.observe(el)
  if (moving) animate(el, t => { if (fps && t - last < 1 / fps - 0.004) return; last = t; el.paint(t) })
  return el
}
export const wait = sec => new Promise(r => setTimeout(r, sec * 1000))
/** Timers that end together with the page that set them. */
export function timers() {
  const all = new Set()
  const after = (sec, f) => { const id = setTimeout(() => { all.delete(id); f() }, sec * 1000); all.add(id); return () => { clearTimeout(id); all.delete(id) } }
  return { after, clear: () => { for (const id of all) clearTimeout(id); all.clear() } }
}
export { icon }
