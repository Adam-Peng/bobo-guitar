// The journey: a guitar neck winding through seven landscapes, with a lesson on every fret. Port of Views/HomeView.swift.
import { CHAPTERS, LESSONS, chapterOf } from './course.js'
import { INK, alpha, mix, canvas, h, view, button, round, starRow, icon, px } from './ui.js'
import { bobo, drawScene, line, pick, grad, scenery } from './art.js'
import { store, tr } from './store.js'

/** A full page over a landscape, with a title and a way back. */
export function sheet(title, scene, close, ...content) {
  return h('div.page.sheet', scenery(scene), h('header', round('back', close, tr('返回', 'Back'), { size: 42, pluck: 6 }), title ? h('h1.pill', title) : null), h('main', ...content))
}

export function home(go) {
  const u = view.u, H = view.h, gap = 168 * u
  let x = 150 * u
  const stops = []
  for (const c of CHAPTERS) { x += 150 * u; for (const l of c.lessons) { stops.push({ lesson: l, chapter: c, x }); x += gap } }
  const width = stops[stops.length - 1].x + 330 * u
  const road = x => { const t = x / gap; return H * (0.6 + 0.085 * Math.sin(t * 1.05) + 0.035 * Math.sin(t * 2.3 + 1)) }
  const starts = CHAPTERS.map((c, i) => i ? Math.round(stops.find(s => s.chapter === c).x - 230 * u) : 0).concat(width)

  // One picture per chapter, drawn when it comes near and dropped again when it is far, so an old tablet can carry the map.
  const tiles = CHAPTERS.map((c, i) => {
    const from = starts[i], w = starts[i + 1] - from, el = h('canvas.tile', { style: { left: from + 'px', width: w + 'px', height: H + 'px' } })
    el.show = on => {
      if (on === el.on) return
      el.on = on
      const d = Math.min(2, devicePixelRatio || 1)
      el.width = on ? Math.round(w * d) : 1; el.height = on ? Math.round(H * d) : 1
      if (!on) return
      const g = el.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0)
      g.save(); drawScene(g, w, H, c.scene, { start: from, before: CHAPTERS[i - 1]?.scene, after: CHAPTERS[i + 1]?.scene }); g.restore()
      g.translate(-from, 0); drawRoad(g, from, from + w)
    }
    return el
  })
  function drawRoad(c, from, to) {
    const a = Math.max(40 * u, from - 12), b = Math.min(width - 90 * u, to + 12)
    const along = (off, color, w, cap = 'round') => { const p = []; for (let x = a; x < b; x += 7) p.push([x, road(x) + off]); p.push([b, road(b) + off]); line(c, p, color, w, cap) }
    along(7 * u, 'rgba(0,0,0,.2)', 62 * u); along(0, '#C58B55', 62 * u); along(0, '#4F3026', 54 * u)
    for (const s of stops) {
      const x = s.x - gap / 2, k = (road(x + 3) - road(x - 3)) / 6, len = 27 * u / Math.sqrt(1 + k * k)
      if (x > from - 100 && x < to + 100 && x > 60 * u) line(c, [[x + k * len, road(x) - len], [x - k * len, road(x) + len]], '#E9E3D3', 4 * u)
    }
    for (let q = 0; q < 6; q++) { const off = (q - 2.5) * 8 * u; along(off + 1.5 * u, 'rgba(0,0,0,.3)', 1.2 * u, 'butt'); along(off, q < 3 ? '#D3A767' : '#EDEAE2', (2.6 - q * 0.3) * u, 'butt') }
  }

  const now = store.current, land = h('div.land', { style: { width: width + 'px', height: H + 'px' } }, tiles)
  for (const c of CHAPTERS) {
    const x = stops.find(s => s.chapter === c).x - 138 * u
    land.append(h('div.sign', { style: { left: x + 'px', top: road(x) - 28 * u + 'px' } }, h('div', h('small', tr(`第 ${c.id} 站`, `Stop ${c.id}`)), h('b', tr(c.title)))))
  }
  for (const s of stops) {
    const stars = store.stars(s.lesson.id), open = store.isOpen(s.lesson), here = s.lesson === now && !store.allDone
    const color = stars ? INK.leaf : here ? INK.coral : open ? INK.sky : '#9A8C88'
    land.append(h('div.node' + (here ? '.here' : ''), { style: { left: s.x + 'px', top: road(s.x) + 'px', '--c': color, '--d': mix(color, '#000000', 0.28), '--s': here ? 74 : 62 } },
      h('button', { onclick: () => go('lesson', s.lesson), disabled: !open, label: `${tr(s.lesson.title)}, ${open ? stars + '/3' : tr('未解锁', 'locked')}` }, icon(open ? s.lesson.icon : 'lock')),
      h('div.tag' + (open ? '' : '.shut'), stars ? starRow(stars, 12) : null, h('span', tr(s.lesson.title)))))
  }
  const place = stops.find(s => s.lesson === now), friend = bobo(66)
  Object.assign(friend.style, { position: 'absolute', margin: 0, left: `calc(${place.x}px - 49.5 * var(--u))`, top: `calc(${road(place.x)}px - 130 * var(--u))`, pointerEvents: 'none' })
  land.append(friend)

  const map = h('div.map', { tabIndex: 0, label: tr('课程地图', 'Lesson map') }, land), near = () => { const a = map.scrollLeft, w = view.w; tiles.forEach((t, i) => t.show(starts[i] < a + w * 1.6 && starts[i + 1] > a - w * 0.6)) }
  map.onscroll = near
  map.onwheel = e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { map.scrollLeft += e.deltaY; e.preventDefault() } }
  drag(map)

  const tab = (ic, text, color, to, pluck) => button(text, () => go(to), { ic, color, pluck, ink: color === INK.sun ? INK.text : '#fff', size: 16, pad: 15 })
  const chip = (ic, text, color) => h('div.pill.chip', icon(ic, { color }), h('span', text))
  const el = h('div.page.home', map,
    h('div.hud',
      h('button.pill.me', { onclick: () => go('parents'), label: tr('进步和设置', 'Progress and settings') }, canvas('.mini', (c, w, hh) => { pick(c, 0, 0, w, hh); c.fillStyle = grad(c, 0, 0, 0, hh, '#FF9A5C', INK.coral); c.fill() }), h('span', store.name || tr('小吉他手', 'Guitarist')), icon('chart', { color: INK.soft })),
      chip('star', String(store.totalStars), INK.sun), store.streak ? chip('flame', tr(`${store.streak} 天`, `${store.streak} d`), INK.coral) : null,
      h('div.gap'), tab('songs', tr('曲库', 'Songs'), INK.sky, 'songs', 2), tab('game', tr('游戏', 'Games'), INK.leaf, 'games', 3), tab('fork', tr('调音', 'Tune'), INK.sun, 'tuner', 4)),
    h('div.goon', button(store.totalStars ? tr(`继续：${now.title[0]}`, `Next: ${now.title[1]}`) : tr('开始', 'Start'), () => go('lesson', now), { ic: 'play', size: 21, pad: 28, pluck: 1 })))
  return { el, start() { map.scrollLeft = place.x - view.w / 2; near() } }
}

/** A mouse can pull the map along too. */
function drag(el) {
  let from = null, moved = false
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { from = [e.clientX, el.scrollLeft]; moved = false } })
  window.addEventListener('pointermove', e => { if (!from) return; if (!el.isConnected) { from = null; return } const d = e.clientX - from[0]; if (Math.abs(d) > 6) moved = true; if (moved) el.scrollLeft = from[1] - d })
  window.addEventListener('pointerup', () => { from = null })
  el.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }, true)
}
export { alpha, chapterOf, LESSONS, px }
