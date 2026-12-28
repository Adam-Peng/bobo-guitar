// Start here: which page is on screen, the first welcome, and the microphone.
import { measure, view, h, button, round, INK, icon } from './ui.js'
import { bobo, scenery } from './art.js'
import { LESSONS } from './course.js'
import { findSong } from './songs.js'
import { store, tr } from './store.js'
import { hub, RobotGuitar } from './audio.js'
import { voice } from './voice.js'
import { home, sheet } from './home.js'
import { lesson } from './lesson.js'
import { gamesMenu, arcade, tuner } from './games.js'
import { songsPage, songPlay } from './songs-page.js'
import { parents, install, canInstall } from './parents.js'

const app = document.getElementById('app'), query = new URLSearchParams(location.search)
let now = null, place = ['home']

// For tests: ?robot plays the guitar by itself, ?auto also walks through the course, ?open=lesson:buns goes straight to a page.
if (query.has('robot')) hub.robot = new RobotGuitar(Number(query.get('slips') ?? 0.12))
if (query.has('fresh')) store.saved = Object.assign(store.saved, { lessonStars: {}, songStars: {}, notes: {}, seconds: {}, best: {}, place: null, cleared: Date.now(), welcomed: false })
for (const k of (query.get('set') || '').split(',').filter(Boolean)) store[k.replace('!', '')] = !k.startsWith('!')
if (query.has('lang')) store.language = query.get('lang')

const PAGES = {
  home: () => home(go), lesson: (l, last) => lesson(l, go, last), songs: () => songsPage(go), song: (s, mode, last) => songPlay(s, mode, go, last), games: () => gamesMenu(go),
  balloons: () => arcade('balloons', go), echo: () => arcade('echo', go), parents: () => parents(go, () => show(place)), welcome, mic: micHelp, back, install: () => ({ el: sheet('', 'seaside', () => go('parents'), h('div.results', install(() => go('parents')))) }),
  tuner: () => { const t = tuner(false, () => go('home')); return { ...t, el: sheet(tr('调音', 'Tuner'), 'night', () => go('home'), t.el) } },
}
const KEPT = new Set(['home', 'songs', 'games', 'balloons', 'echo', 'tuner', 'parents'])
const LISTENS = new Set(['lesson', 'song', 'balloons', 'echo', 'tuner'])

function show(where) {
  const scroll = where[0] === place[0] ? document.querySelector('.scroll')?.scrollTop : 0
  now?.stop?.(); voice.stop()
  place = where
  if (KEPT.has(where[0]) && store.place?.at !== where[0]) store.place = { at: where[0] }          // lessons and songs keep their own, with every step
  document.documentElement.lang = store.language === 'zh' ? 'zh-CN' : 'en'
  now = PAGES[where[0]](...where.slice(1))
  now.el.classList.add('fade')
  app.replaceChildren(now.el)
  if (scroll) document.querySelector('.scroll').scrollTop = scroll
  now.start?.()
}
async function go(name, ...rest) {
  if (name === 'next') { const l = LESSONS[LESSONS.indexOf(rest[0]) + 1]; return go(...(l ? ['lesson', l] : ['home'])) }
  hub.start()
  const silent = store.touchPlay || rest[1]?.listen
  if (LISTENS.has(name) && !silent && !(await hub.openMic())) return show(['mic', name, ...rest])
  show([name, ...rest])
}

/** Where the last visit stopped, as something `go` understands; null when that place no longer exists. */
function lastPlace() {
  const p = store.place
  if (p?.at === 'lesson') { const l = LESSONS.find(l => l.id === p.id); return l ? ['lesson', l, p] : null }
  if (p?.at === 'song') { const s = findSong(p.id); return s && p.mode ? ['song', s, p.mode, p] : null }
  return KEPT.has(p?.at) ? [p.at] : null
}
/** Browsers give sound and microphone only after a touch, so a page that listens opens behind one tap. */
function back(target) {
  const [at, what, , last] = target, title = at === 'lesson' || at === 'song' ? tr(what.title) : { balloons: tr('气球', 'Balloons'), echo: tr('回声山谷', 'Echo Valley'), tuner: tr('调音', 'Tuner') }[at]
  const p = at === 'lesson' ? target[2] : last, where = [at === 'lesson' && tr(`第 ${p.step + 1} 步，共 ${what.stages.length} 步`, `Step ${p.step + 1} of ${what.stages.length}`), p?.notes?.length && tr(`弹到第 ${p.notes.length + 1} 个音`, `at note ${p.notes.length + 1}`)].filter(Boolean).join(' · ')
  return { el: h('div.page.welcome', scenery('meadow'), h('div.card', bobo(140, 'happy'), h('div.what', h('h1', store.name ? tr(`${store.name}，欢迎回来！`, `Welcome back, ${store.name}!`) : tr('欢迎回来！', 'Welcome back!')), h('p', tr('上次到：', 'You were at: ') + title + (where ? ' · ' + where : '')),
    h('div.row', button(tr('接着弹', 'Go on'), () => go(...target), { ic: 'play', size: 22 }), button(tr('去地图', 'Map'), () => go('home'), { ic: 'map', color: INK.bone, ink: INK.text, size: 16 }))))) }
}
// Where the map or a list was scrolled to.
app.addEventListener('scroll', e => { clearTimeout(app.later); app.later = setTimeout(() => { if (KEPT.has(place[0]) && store.place?.at === place[0] && e.target.isConnected) { const x = e.target.scrollLeft || e.target.scrollTop; store.change(s => { s.place.scroll = x / view.u }) } }, 250) }, true)

/** First visit: the Home Screen, a name, and the microphone, one thing at a time. */
function welcome() {
  let step = 0
  const box = h('div.what'), friend = bobo(150, 'happy'), next = () => { step++; draw() }
  // Saved first: on claude.ai the page starts again once the microphone is allowed.
  async function allow() { store.welcomed = true; store.write(); hub.start(); await hub.openMic(); navigator.storage?.persist?.()?.catch?.(() => {}); show(['home']) }
  function draw() {
    friend.mood = step === 1 ? 'listening' : 'happy'
    const name = h('input', { type: 'text', id: 'first-name', maxLength: 20, value: store.name, placeholder: tr('写在这里（可以不写）', 'Type here (optional)'), oninput: () => { store.name = name.value.trim() }, onkeydown: e => { if (e.key === 'Enter') next() } })
    box.replaceChildren(...[
      () => [h('h1', tr('你好，我是拨拨！你叫什么名字？', "Hi, I'm Bobo! What's your name?")), name, button(tr('好了', 'Next'), next, { ic: 'next', size: 21 })],
      () => [h('h1', tr('让我听听你的吉他', 'Let me hear your guitar')), h('p', tr('请允许使用麦克风，这样我才知道你弹对了没有。声音只在这台设备上听，不会录下来。', 'Please allow the microphone, so I can tell when you play it right. I listen on this device only and record nothing.')), button(tr('好，开始吧', "OK, let's go"), allow, { ic: 'mic', size: 21 })],
    ][step]())
  }
  const card = h('div.card', friend, box), el = h('div.page.welcome', scenery('meadow'), canInstall() ? install(() => el.replaceChild(card, el.lastChild), true) : card)
  draw()
  return { el }
}

/** The microphone was refused, or is not there. */
function micHelp(...then) {
  const wanted = then.length ? then : ['home']
  const how = !window.isSecureContext ? tr('这个网址不是 https 开头，浏览器不允许它使用麦克风。', 'Browsers allow the microphone only on addresses that begin with https.')
    : hub.why === 'NotFoundError' ? tr('没有找到麦克风。请检查这台设备有没有麦克风，或者有没有插好。', 'No microphone was found. Please check that this device has one and that it is plugged in.')
    : window.claude ? tr('如果现在是在 Claude app 里打开的，请改用 Safari 或 Chrome 打开这个网址：app 里不能用麦克风。已经在浏览器里的话，请允许使用麦克风，再点「再试一次」。', 'If this is open inside the Claude app, please open the same address in Safari or Chrome: the app gives pages no microphone. If you are already in a browser, allow the microphone and tap “Try again”.')
    : tr('请在浏览器的网站设置里，把这个网页的麦克风改成「允许」，再点「再试一次」。', "In the browser's settings for this website, set the microphone to “Allow”, then tap “Try again”.")
  return { el: sheet('', 'woods', () => go('home'), h('div.results', h('div.card.panel', bobo(90, 'listening'), h('h2', tr('我听不到你的吉他', "I can't hear your guitar")), h('p', how), h('div.row',
    button(tr('点屏幕来弹', 'Play on the screen'), () => { store.touchPlay = true; go(...wanted) }, { color: INK.sky, size: 16 }), button(tr('再试一次', 'Try again'), () => { store.touchPlay = false; go(...wanted) }, { ic: 'mic', size: 16 }))))) }
}

// Sound starts with the first touch, and has to be woken after a phone call or a pause.
let touched = false
const wake = () => { hub.start(); voice.unlock(); if (!touched) { touched = true; navigator.storage?.persist?.()?.catch?.(() => {}) } }          // and the browser is asked not to clear our data
for (const e of ['pointerup', 'keydown']) window.addEventListener(e, wake, true)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { store.write(); store.copy(); voice.stop(); return }
  if (hub.ctx) { hub.start(); if (hub.listener && hub.mic === 'granted') hub.openMic() }
  if (hub.awake) hub.stayAwake(true)
})
window.addEventListener('pagehide', () => { store.write(); store.copy() })

const paused = h('button.veil.paused', { onclick: wake, hidden: true }, h('span.card', icon('play'), h('b')))
document.body.append(paused)
let quietSince = 0
setInterval(() => {
  const off = !!hub.listener && !hub.running
  quietSince = off ? quietSince || performance.now() : 0
  const show = off && performance.now() - quietSince > 700
  if (paused.hidden === show) { paused.hidden = !show; paused.querySelector('b').textContent = tr('点一下，继续弹', 'Tap to go on') }
}, 300)

let sized = ''
function resize() {
  measure()
  paused.classList.toggle('turned', view.turned)
  const key = [view.w, view.h].map(n => Math.round(n)).join('x')
  // The map is laid out for one size; everything else adapts by itself, so a game in progress is never interrupted.
  if (key !== sized && sized && place[0] === 'home' && store.welcomed) show(place)
  sized = key
}
window.addEventListener('resize', resize)
window.addEventListener('orientationchange', () => setTimeout(resize, 300))
resize()
hub.checkMic()

window.bobo = { hub, store, go, view, log: [], get page() { return place[0] }, get place() { return place } }
const [first, id, how] = (query.get('open') || '').split(':')
if (first) store.welcomed = true
const target = first === 'lesson' ? ['lesson', LESSONS.find(l => l.id === id)] : first === 'song' ? ['song', findSong(id), how === 'wait' ? { wait: true } : how === 'listen' ? { listen: 1 } : { tempo: Number(how) || 1 }] : first ? [first] : null
// The first copy of the data may have been lost; then wait for the second one.
if (store.empty) await Promise.race([store.ready, new Promise(r => setTimeout(r, 1500))])
if (target) go(...target)
else if (!store.welcomed) show(['welcome'])
else {
  const last = lastPlace() ?? ['home'], scroll = store.place?.scroll
  show(LISTENS.has(last[0]) ? ['back', last] : last)
  if (scroll) requestAnimationFrame(() => { const e = document.querySelector('.map:not(.neck)') ?? document.querySelector('.scroll'); if (e) { if (e.classList.contains('map')) e.scrollLeft = scroll * view.u; else e.scrollTop = scroll * view.u } })
}

if ('serviceWorker' in navigator && !window.claude && !query.has('nosw')) navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(e => console.warn('Offline use:', e.message))
export { round }
