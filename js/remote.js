// The guitar as a remote control, so nobody has to put it down to touch the screen: string 1 goes on, string 6 goes back, two
// knocks on the wood call Bobo. Every button that can be reached this way carries a little sign, see `keyed` in ui.js. What was
// meant is decided in signals.js; here it only finds its button. While a tune is played the strings belong to the music, and only
// knocking is left. Whatever the page itself plays is ignored, or Bobo would turn his own pages.
import { h, button, timers, keySign } from './ui.js'
import { bobo } from './art.js'
import { store, tr } from './store.js'
import { hub } from './audio.js'
import { stringAt } from './signals.js'

keySign.thinOnTop = () => store.thinOnTop
const app = document.getElementById('app'), secs = () => performance.now() / 1000
export const remote = {
  on: false, log: [], aimed: null,
  /** Can the guitar be heard at all? The signs on the buttons are only shown then. */
  look() {
    const on = !!store.remote && hub.mic === 'granted' && hub.hears && hub.running && !hub.dead && !store.touchPlay
    if (on !== this.on) { this.on = on; document.documentElement.classList.toggle('plucks', on); if (!on) this.aim(null) }
    if (on) this.explain()
  },
  /** The buttons that can be meant now: those of the dialog on top, if there is one */
  find(sel) { const top = [...app.querySelectorAll('.veil')].pop() ?? app; return [...top.querySelectorAll(sel)].find(b => !b.disabled && b.offsetParent) },
  target(s) {
    if (s.knock) return this.find('[data-knock]')
    if (s.strum) return this.find('[data-strum]')
    const midi = s.string || s.aim
    for (const b of app.querySelectorAll('[data-note]')) if (Math.abs(midi - b.dataset.note) < 0.6) return this.find('[data-note]')
    // Before the first tuning the strings may be far off; later a finger on the second string must not pass for the first.
    const n = stringAt(midi, store.stars('hello') && !app.querySelector('.tuner') ? 1.2 : 2.4)
    return n ? this.find(`[data-pluck="${n}"]`) : null
  },
  aim(b) { if (this.aimed === b) return; this.aimed?.classList.remove('aimed'); this.aimed = b; b?.classList.add('aimed') },
  hear(s) {
    if (s.aim === 0) return this.aim(null)
    if (!this.on) return
    const began = secs() - Math.max(0, hub.now() - s.at), b = this.target(s)
    if (!b || began < (b.keyedAt ?? 0) + (b.rest ?? 0.05)) return this.aim(null)          // it was played before this button was there
    if (s.aim) return this.aim(b)
    this.aim(null); this.log.push([s.knock ? 'knock' : s.strum ? 'strum' : Math.round(s.string * 10) / 10, b.textContent || b.getAttribute('aria-label')])
    b.classList.add('fired'); setTimeout(() => b.classList.remove('fired'), 300)
    b.click()
  },
  /** Told once, as soon as there is something to try it on, and tried at once: the sheet goes away with string 1. */
  explain() {
    if (store.knowsKeys || !store.stars('hello') || this.telling || app.querySelector('.veil') || !this.find('[data-pluck]')) return
    const page = app.firstElementChild; this.telling = true
    setTimeout(() => {
      this.telling = false
      if (!this.on || app.firstElementChild !== page || app.querySelector('.veil') || !this.find('[data-pluck]')) return
      const row = (sign, text) => h('p.step', sign, h('span', text)), shut = () => { store.knowsKeys = true; veil.remove() }
      const veil = h('div.veil', h('div.card.panel.enter', { role: 'dialog', label: tr('用吉他翻页', 'Turn pages with your guitar') }, bobo(76, 'happy'), h('h2', tr('你的吉他能翻页啦！', 'Your guitar can turn the pages!')),
        row(keySign(1), tr('弹第 1 弦，让它响一会儿：下一步', 'Pluck string 1 and let it ring: go on')), row(keySign(6), tr('弹第 6 弦，让它响一会儿：回上一步', 'Pluck string 6 and let it ring: go back')),
        row(keySign('knock'), tr('在琴箱上敲两下：拨拨来帮忙', 'Knock twice on the wood: I come and help')), button(tr('试一试', 'Try it now'), shut, { ic: 'next', size: 18, pluck: 1 })))
      page.append(veil)
    }, 1600)
  },
}
hub.onSignal = s => remote.hear(s)
for (const w of [hub.watchers, store.watchers]) w.add(() => remote.look())

/** What Bobo offers after two knocks: [{text, ic, pluck, color, act}]. The first one is also chosen by itself after a while. */
export function help(page, choices) {
  if (page.querySelector('.veil')) return
  const clock = timers(), pick = c => { clock.clear(); veil.remove(); c.act() }
  const veil = h('div.veil', { onclick: e => { if (e.target === veil) pick(choices[0]) } }, h('div.card.panel.helper.enter', { role: 'dialog', label: tr('拨拨来帮忙', 'Bobo helps') }, h('div.row', bobo(70, 'happy'), h('h2', tr('我来啦！要做什么？', "Here I am! What would you like?"))),
    h('div.offers', choices.filter(Boolean).map(c => button(c.text, () => pick(c), { size: 17, pad: 20, ...c })))))
  page.append(veil); clock.after(20, () => { if (veil.isConnected) pick(choices[0]) })
  return () => { clock.clear(); veil.remove() }
}
/** The little button that calls Bobo, by a touch or by knocking */
export const helper = act => button('', act, { ic: 'knock', size: 13, pad: 10, color: '#FFF3D9', ink: '#2A2A48', label: tr('帮帮我（敲两下琴箱）', 'Help (knock twice on the wood)'), knock: true, cls: '.helps' })
