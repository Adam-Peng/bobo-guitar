// Bobo's wardrobe: every hat that the stars have earned, and how many stars the next one takes.
import { INK, h, view, button, canvas, icon } from './ui.js'
import { bobo, drawBobo, sparkle } from './art.js'
import { HATS, earned, nextHat, unwrap } from './hats.js'
import { store, tr } from './store.js'
import { sheet } from './home.js'
import { hub } from './audio.js'

export function wardrobe(go) {
  const fresh = unwrap(), mine = new Set(earned()), next = nextHat(), friend = bobo(view.h / view.u < 520 ? 88 : 132, 'happy'), shine = sparkle(280), name = h('h2')
  const still = hat => canvas('.wear', (c, w, hh) => { if (!mine.has(hat) && hat) c.globalAlpha = 0.32; drawBobo(c, w / 2, hh * 0.63, hh * 0.5, 'idle', 0.9, hat) })
  const cards = [null, ...HATS].map(hat => {
    const open = !hat || mine.has(hat), e = h('button.hatcard' + (open ? '' : '.shut'), { onclick: () => open ? wear(hat) : nudge(e), 'aria-disabled': String(!open), label: hat ? tr(hat.title) + (open ? '' : tr(`，要 ${hat.stars} 颗星`, `, needs ${hat.stars} stars`)) : tr('不戴', 'Nothing') }, still(hat),
      open ? h('span', hat ? tr(hat.title) : tr('不戴', 'Nothing')) : h('span.need', icon('star', { color: INK.sun }), String(hat.stars)))
    e.hat = hat; return e
  })
  const nudge = e => { e.classList.remove('no'); void e.offsetWidth; e.classList.add('no') }
  function look() { for (const c of cards) c.classList.toggle('on', (c.hat?.id ?? '') === (store.hat || '')); name.textContent = tr(cards.find(c => c.classList.contains('on'))?.hat?.title ?? ['拨拨', 'Bobo']) }
  function wear(hat, loud = true) { store.hat = hat?.id ?? ''; look(); if (!loud) return; shine.fire(); hub.playMidi(67, undefined, 0.35); hub.playMidi(72, hub.now() + 0.1, 0.35) }
  const turn = () => { const can = cards.filter(c => !c.hat || mine.has(c.hat)), i = can.findIndex(c => c.classList.contains('on')); wear(can[(i + 1) % can.length].hat) }
  const had = next ? [0, ...HATS.map(x => x.stars)][HATS.indexOf(next)] : 0
  const el = sheet(tr('拨拨的衣橱', "Bobo's wardrobe"), 'seaside', () => go('home'), h('div.wardrobe',
    h('div.card.mirror', h('div.who', friend, shine), name,
      next ? h('div.until', h('span', icon('star', { color: INK.sun }), `${store.totalStars} / ${next.stars}`), h('i', h('b', { style: { width: 100 * (store.totalStars - had) / (next.stars - had) + '%' } }))) : null,
      mine.size ? button(tr('换一个', 'Try the next'), turn, { ic: 'again', color: INK.sky, size: 16, pad: 18, pluck: 1 }) : null),
    h('div.scroll', h('div.hats', cards))))
  look()
  return { el, start() { if (fresh) { shine.fire(); hub.cheer() } } }
}
