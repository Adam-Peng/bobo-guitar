// Start here: which page is on screen, the first welcome, and the microphone.
import { measure, view, h, button, round, INK, icon } from './ui.js'
import { bobo, scenery } from './art.js'
import { LESSONS } from './course.js'
import { songOf } from './levels.js'
import { store, tr } from './store.js'
import { hub, RobotGuitar } from './audio.js'
import { voice } from './voice.js'
import { home, sheet } from './home.js'
import { lesson } from './lesson.js'
import { gamesMenu, arcade, tuner } from './games.js'
import { songsPage, songPlay } from './songs-page.js'
import { addSong } from './add-page.js'
import { parents, install, canInstall, installed } from './parents.js'
import { keepNew, waiting, restart } from './update.js'
import { remote } from './remote.js'
import { wardrobe } from './wardrobe.js'

const app = document.getElementById('app'), query = new URLSearchParams(location.search)
let now = null, place = ['home']

// For tests: ?robot plays the guitar by itself, ?auto also walks through the course, ?open=lesson:buns goes straight to a page.
if (query.has('robot')) hub.robot = new RobotGuitar(Number(query.get('slips') ?? 0.12))
if (query.has('fresh')) store.saved = Object.assign(store.saved, { lessonStars: {}, songStars: {}, songBeat: {}, hat: '', hatsSeen: 0, notes: {}, seconds: {}, best: {}, place: null, cleared: Date.now(), welcomed: false })
for (const k of (query.get('set') || '').split(',').filter(Boolean)) store[k.replace('!', '')] = !k.startsWith('!')
if (query.has('lang')) store.language = query.get('lang')

const PAGES = {
  home: () => home(go), hats: () => wardrobe(go), lesson: (l, last) => lesson(l, go, last), songs: () => songsPage(go), add: () => addSong(go), song: (s, mode, last) => songPlay(s, mode, go, last), games: () => gamesMenu(go),
  balloons: () => arcade('balloons', go), echo: () => arcade('echo', go), parents: () => parents(go, () => show(place)), welcome, mic: micHelp, back, install: () => ({ el: sheet('', 'seaside', () => go('parents'), h('div.results', install(() => go('parents')))) }),
  tuner: () => { const t = tuner(false, () => go('home'), () => go('home')); const el = sheet(tr('调音', 'Tuner'), 'night', () => go('home'), t.el); delete el.querySelector('header .round').dataset.pluck; return { ...t, el } },
}
const KEPT = new Set(['home', 'hats', 'songs', 'add', 'games', 'balloons', 'echo', 'tuner', 'parents'])
const LISTENS = new Set(['lesson', 'song', 'balloons', 'echo', 'tuner'])

function show(where) {
  const scroll = where[0] === place[0] ? document.querySelector('.scroll')?.scrollTop : 0
  now?.stop?.(); voice.stop()
  place = where
  if (KEPT.has(where[0]) && store.place?.at !== where[0]) store.place = { at: where[0] }          // lessons and songs keep their own, with every step
  if (waiting() && KEPT.has(where[0]) && !LISTENS.has(where[0]) && restart()) return          // between two pages is a good moment for a new version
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
  const silent = store.touchPlay && name !== 'tuner' || rest[1]?.listen          // there is no tuning without a microphone
  if (LISTENS.has(name) && !silent) { if (!(await hub.openMic())) return show(['mic', name, ...rest]); store.touchPlay = false }
  show([name, ...rest])
}

/** Where the last visit stopped, as something `go` understands; null when that place no longer exists. */
function lastPlace() {
  const p = store.place
  if (p?.at === 'lesson') { const l = LESSONS.find(l => l.id === p.id); return l ? ['lesson', l, p] : null }
  if (p?.at === 'song') { const s = songOf(p.id); return s && p.mode ? ['song', s, p.mode, p] : null }
  return KEPT.has(p?.at) ? [p.at] : null
}
/** This very page again, with everything that has been played on it. */
const here = () => ['lesson', 'song'].includes(place[0]) ? lastPlace() ?? place : place
hub.useGuitar = () => { store.touchPlay = false; go(...here()) }
/** Somebody should be heard right now. */
const heeding = () => !!hub.listener && !store.touchPlay && !place[2]?.listen && place[0] !== 'mic'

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
  async function allow() { store.welcomed = true; store.write(); hub.start(); const heard = await hub.openMic(); navigator.storage?.persist?.()?.catch?.(() => {}); show([heard ? 'home' : 'mic']) }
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

/** Windows inside other apps (Claude, WeChat, Instagram…). Many refuse the microphone without ever asking, and no setting changes that. */
const inside = () => { const ua = navigator.userAgent; return !!window.claude || !installed() && (/\bClaude\/|MicroMessenger|FBAN|FBAV|Instagram|; wv\)/.test(ua) || /AppleWebKit/.test(ua) && !/Safari\//.test(ua)) }

/** Why nothing can be heard, and what to do about it on this very device. */
function micTrouble() {
  const ua = navigator.userAgent, apple = /iPhone|iPad/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, mac = /Macintosh/.test(ua) && !apple
  if (!window.isSecureContext) return tr('这个网址不是 https 开头，浏览器不允许它使用麦克风。', 'Browsers allow the microphone only on addresses that begin with https.')
  if (hub.mic === 'granted' && hub.dead) return tr('麦克风已经允许了，但是一点声音都没有传过来。请检查它有没有被静音、有没有选错，或者拔掉耳机再试。', 'The microphone is allowed, but no sound at all arrives from it. Please check that it is not muted and is the right one, or unplug the headphones and try again.')
  if (hub.why === 'NotFoundError') return tr('没有找到麦克风。请检查这台设备有没有麦克风，或者有没有插好。', 'No microphone was found. Please check that this device has one and that it is plugged in.')
  if (hub.why === 'NotReadableError' || hub.why === 'AbortError') return tr('麦克风正被别的 app 占用。请先关掉通话或录音的 app，再试一次。', 'Another app is using the microphone. Please close calls and recorders, then try again.')
  if (hub.why !== 'NotAllowedError' && hub.why !== 'SecurityError') return tr(`麦克风没能启动（${hub.why || '?'}）。请关掉这个网页，重新打开再试。`, `The microphone did not start (${hub.why || '?'}). Please close this page, open it again and try once more.`)
  if (/system/i.test(hub.words || '')) return mac ? tr('电脑没有把麦克风给这个浏览器。请打开「系统设置 → 隐私与安全性 → 麦克风」，打开这个浏览器，然后把浏览器完全退出再打开。', 'The computer keeps the microphone from this browser. Open System Settings → Privacy & Security → Microphone, switch this browser on, then quit the browser and open it again.')
    : tr('这台设备没有把麦克风给浏览器。请在系统设置的麦克风权限里打开这个浏览器，再重新打开它。', "The device keeps the microphone from this browser. Switch this browser on in the device's microphone settings, then open it again.")
  if (apple && installed()) return tr('请把拨拨吉他完全关掉再打开，问到麦克风时点「允许」。没有问的话，请到「设置」里找到 Safari 的「麦克风」，改成「询问」或「允许」。', 'Close Bobo Guitar completely, open it again, and tap “Allow” when it asks for the microphone. If it does not ask, open Settings, find Microphone under Safari, and choose “Ask” or “Allow”.')
  if (apple) return tr('请点网址旁边的菜单，打开「网站设置」，把「麦克风」改成「允许」，再点「再试一次」。', 'Tap the menu beside the address, open Website Settings, set Microphone to “Allow”, then tap “Try again”.')
  return tr('请点网址左边的小图标，把「麦克风」打开，再点「再试一次」。', 'Click the small icon to the left of the address, switch Microphone on, then choose “Try again”.')
}

/** The microphone was refused, or is not there. */
let tried = false
function micHelp(...then) {
  const wanted = then.length ? then : ['home'], again = tried
  const elsewhere = inside() && window.isSecureContext && hub.mic !== 'granted' && !['NotFoundError', 'NotReadableError', 'AbortError'].includes(hub.why)
  tried = false
  async function retry() {
    hub.start()
    if (hub.dead) hub.closeMic()
    if (await hub.openMic()) { store.touchPlay = false; go(...wanted) } else { tried = true; show(['mic', ...then]) }
  }
  // Somebody has just allowed it in the settings: no need to press anything.
  const watch = () => { if (hub.allowed) { hub.allowed = false; retry() } }
  const address = h('b.address', location.origin.replace(/^https:\/\//, '') + location.pathname)
  const copy = button(tr('复制网址', 'Copy the address'), async () => {
    const url = location.origin + location.pathname
    let ok = await (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => true, () => false)
    if (!ok) { getSelection().selectAllChildren(address); try { ok = document.execCommand('copy') } catch { /* it stays marked, ready to be copied by hand */ } }
    copy.lastChild.textContent = ok ? tr('复制好了', 'Copied') : tr('已选中，请手动复制', 'Selected: now copy it')
  }, { size: 16 })
  const el = sheet('', 'woods', () => go('home'), h('div.results', h('div.card.panel', bobo(90, 'listening'),
    h('h2', elsewhere ? tr('请换到 Safari 或 Chrome 里打开', 'Please open me in Safari or Chrome') : again ? tr('还是听不到你的吉他', "I still can't hear your guitar") : tr('我听不到你的吉他', "I can't hear your guitar")),
    h('p', elsewhere ? tr('这个窗口在别的 app 里面，它不让网页使用麦克风，改设置也没有用。请把下面的网址放到 Safari 或 Chrome 里打开。', 'This window belongs to another app, and it gives pages no microphone. No setting changes that. Please open this address in Safari or Chrome:') : micTrouble()),
    elsewhere ? address : null,
    h('div.row', button(tr('没有吉他？点屏幕弹', 'No guitar? Tap the screen'), () => { store.touchPlay = true; go(...wanted) }, { color: INK.bone, ink: INK.text, size: 16 }),
      elsewhere ? copy : button(tr('再试一次', 'Try again'), retry, { ic: 'mic', size: 16 })))))
  return { el, start: () => hub.watchers.add(watch), stop: () => hub.watchers.delete(watch) }
}

// Sound starts with the first touch, and has to be woken after a phone call or a pause.
let touched = false
const wake = () => { hub.start(); voice.unlock(); if (heeding() && hub.mic === 'granted' && !hub.hears || store.remote && !store.touchPlay && hub.mic === 'unknown' && hub.permission === 'granted') hub.openMic(); if (!touched) { touched = true; navigator.storage?.persist?.()?.catch?.(() => {}) } }          // and the browser is asked not to clear our data
for (const e of ['pointerup', 'keydown']) window.addEventListener(e, wake, true)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { store.write(); store.copy(); voice.stop(); now?.rest?.(); return }
  if (hub.ctx) { hub.start(); if (hub.listener && hub.mic === 'granted') hub.openMic() }
  if (hub.awake) hub.stayAwake(true)
})
window.addEventListener('pagehide', () => { store.write(); store.copy() })

const paused = h('button.veil.paused', { onclick: wake, hidden: true }, h('span.card', icon('play'), h('b')))
document.body.append(paused)
// The microphone is open but dead silent, or was taken away: say so, but do not interrupt.
const deaf = h('button.deaf', { onclick: async () => { if (hub.dead || !(await hub.openMic())) show(['mic', ...here()]) }, hidden: true }, icon('mic'), h('span'))
let quietSince = 0
setInterval(() => {
  const off = !!hub.listener && !hub.running
  quietSince = off ? quietSince || performance.now() : 0
  const show = off && performance.now() - quietSince > 700
  remote.look()
  const mute = heeding() && (hub.dead || !hub.hears)
  if (mute && deaf.parentNode !== now.el) now.el.append(deaf)
  if (deaf.hidden === mute) { deaf.hidden = !mute; deaf.lastChild.textContent = hub.dead ? tr('麦克风没有声音，点这里看看', 'The microphone is silent. Tap here') : tr('麦克风断开了，点这里接着听', 'The microphone was switched off. Tap here') }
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

window.bobo = { hub, store, go, remote, view, log: [], get page() { return place[0] }, get place() { return place } }
const [first, id, how] = (query.get('open') || '').split(':')
if (first) store.welcomed = true
const target = first === 'lesson' ? ['lesson', LESSONS.find(l => l.id === id)] : first === 'song' ? ['song', songOf(id), how === 'wait' ? { wait: true } : how === 'listen' ? { listen: 1, band: true } : how?.startsWith('band') ? { tempo: Number(how.slice(4)) || 1, band: true } : { tempo: Number(how) || 1 }] : first ? [first] : null
// The first copy of the data may have been lost; then wait for the second one.
if (store.empty) await Promise.race([store.ready, new Promise(r => setTimeout(r, 1500))])
if (target) go(...target)
else if (!store.welcomed) show(['welcome'])
else {
  const last = lastPlace() ?? ['home'], scroll = store.place?.scroll
  show(LISTENS.has(last[0]) ? ['back', last] : last)
  if (scroll) requestAnimationFrame(() => { const e = document.querySelector('.map:not(.neck)') ?? document.querySelector('.scroll'); if (e) { if (e.classList.contains('map')) e.scrollLeft = scroll * view.u; else e.scrollTop = scroll * view.u } })
}

if ('serviceWorker' in navigator && !window.claude && !query.has('nosw')) {
  const free = () => ['home', 'hats', 'songs', 'games', 'back', 'install', 'mic'].includes(place[0]) && document.activeElement?.tagName !== 'INPUT'
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).then(r => keepNew(r, free)).catch(e => console.warn('Offline use:', e.message))
}
export { round }
