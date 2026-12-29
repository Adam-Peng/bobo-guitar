// For the grown-ups: how practice is going, and the settings. Port of Views/ParentsView.swift.
import { INK, h, px, button } from './ui.js'
import { SKINS } from './art.js'
import { Neck } from './neck.js'
import { store, tr } from './store.js'
import { sheet } from './home.js'
import { hub } from './audio.js'
import { voice } from './voice.js'

/** Running from its own icon, without the browser around it. */
export const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
let offer = null
globalThis.addEventListener?.('beforeinstallprompt', e => { e.preventDefault(); offer = e })
export const canInstall = () => !window.claude && window.isSecureContext && !installed() && (!!offer || navigator.maxTouchPoints > 0)

/** How to put Bobo on the home screen. It matters: an iPad may clear a website's data after a week without a visit, but not an installed one's. */
export function install(done, first = false) {
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent), step = (n, t) => h('p.step', h('b', String(n)), h('span', t))
  return h('div.card.panel.enter', h('h2', tr('先把拨拨放到桌面上', 'Put Bobo on the Home Screen')), h('p', tr('这样能全屏打开，断网也能用，进度也不容易丢。', 'Then it opens full screen, works offline and keeps your progress safer.')),
    ...(offer ? [button(tr('装到桌面', 'Install'), async () => { offer.prompt(); await offer.userChoice; offer = null; done() }, { ic: 'check', size: 19 })]
      : apple ? [step(1, tr('点 Safari 的「分享」按钮（方框加向上箭头）', 'Tap the Share button in Safari (a square with an arrow up)')), step(2, tr('选「添加到主屏幕」', 'Choose “Add to Home Screen”')), step(3, tr('以后都从桌面上的拨拨图标打开', 'From now on, open it with the Bobo icon'))]
      : [step(1, tr('打开浏览器菜单', 'Open the browser menu')), step(2, tr('选「安装应用」或「添加到主屏幕」', 'Choose “Install app” or “Add to Home Screen”'))]),
    first && apple ? h('p.small', tr('先放到桌面再开始：两边的进度是分开存的。', 'Do this before you begin: the icon and Safari keep separate progress.')) : null,
    button(first ? tr('先在这里试试', 'Try it here first') : tr('知道了', 'OK'), done, { color: INK.bone, ink: INK.text, size: 15 }))
}

/** A copy of all progress as a file, for moving to another device. */
async function saveFile() {
  const d = new Date(), f = new File([JSON.stringify(store.saved)], `bobo-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}.json`, { type: 'application/json' })
  if (navigator.maxTouchPoints && navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }) } catch (e) { if (e.name === 'AbortError') return } }
  const a = h('a', { href: URL.createObjectURL(f), download: f.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

export function parents(go, redraw) {
  const panel = (title, ...kids) => h('section.card', h('h2', title), ...kids), row = (t, ...kids) => h('div.set', h('span', t), ...kids)
  const toggle = (t, key) => { const i = h('input', { type: 'checkbox', checked: store[key], onchange: () => { store[key] = i.checked; if (key === 'lefty' || key === 'thinOnTop') redraw() } }); return h('label.set', h('span', t), i, h('i.switch')) }
  const pickOne = (name, options, value, set) => h('div.seg', { role: 'radiogroup', label: name }, options.map(([v, t]) => h('button' + (v === value ? '.on' : ''), { role: 'radio', 'aria-checked': String(v === value), onclick: () => { set(v); redraw() } }, t)))
  const days = [6, 5, 4, 3, 2, 1, 0].map(n => { const d = new Date(); d.setDate(d.getDate() - n); return [n, store.minutes(n), d.toLocaleDateString(store.language === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'narrow' })] }), top = Math.max(10, ...days.map(d => d[1]))
  const legend = (c, t) => h('span', h('i', { style: { background: c } }), t)
  const name = h('input', { type: 'text', id: 'name', value: store.name, maxLength: 20, placeholder: tr('小吉他手', 'Guitarist'), oninput: () => { store.name = name.value.trim() } })
  let sure = false
  const erase = h('button.plain', { onclick: () => { if (!sure) { sure = true; erase.textContent = tr('确定清除？', 'Really erase?') } else { store.reset(); redraw() } } }, tr('清除', 'Erase'))
  const offline = h('b.state', '…'), file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
    try { const x = JSON.parse(await file.files[0].text()); if (!x.lessonStars) throw Error('not a backup'); store.merge({ ...x, cleared: store.saved.cleared }); redraw() } catch { said.textContent = tr('这个文件读不了，进度没有变。', 'That file could not be read. Nothing has changed.') }
  } }), said = h('p.note.warn')
  Promise.resolve(!window.claude && navigator.serviceWorker?.controller && caches.has('bobo')).then(ok => { offline.textContent = window.claude ? tr('这个试用网址要联网', 'This trial address needs a network') : ok ? tr('准备好了 ✓', 'Ready ✓') : tr('联网打开一次就好', 'Open it once with a network') }, () => {})
  const neck = new Neck({ hand: false, mastery: m => store.mastery(m), cls: '.map' })
  const el = sheet(tr('进步和设置', 'Progress & settings'), 'peak', () => go('home'), h('div.scroll',
    h('div.two', panel(tr('最近七天的练习（分钟）', 'Practice this week (minutes)'), h('div.week', days.map(([n, m, d]) => h('div' + (n ? '' : '.today'), h('b', m >= 1 ? String(Math.round(m)) : ' '), h('i', { style: { height: px(Math.max(8, 78 * m / top)), background: m >= 1 ? INK.leaf : 'rgba(42,42,72,.1)' } }), h('span', d))))),
      panel(tr('哪些音掌握了', 'How each note is going'), neck.el, h('div.legend', legend(INK.leaf, tr('很稳', 'Solid')), legend(INK.sun, tr('还行', 'Getting there')), legend(INK.coral, tr('要多练', 'Needs practice'))))),
    panel(tr('设置', 'Settings'),
      h('label.set', h('span', tr('名字', 'Name')), name),
      row('语言 / Language', pickOne('Language', [['zh', '中文'], ['en', 'English']], store.language, v => { store.language = v })),
      row(tr('拨弦用', 'Plucks with'), pickOne(tr('拨弦用', 'Plucks with'), [[true, tr('拨片', 'Pick')], [false, tr('手指', 'Fingers')]], store.usesPick, v => { store.usesPick = v })),
      row(tr('肤色', 'Skin tone'), h('div.skins', SKINS.map((s, i) => h('button' + (store.skin === i ? '.on' : ''), { label: String(i + 1), style: { background: s[0] }, onclick: () => { store.skin = i; redraw() } })))),
      toggle(tr('左手琴', 'Left-handed guitar'), 'lefty'), toggle(tr('细弦画在上面（和六线谱一样）', 'Thin string on top (like printed tab)'), 'thinOnTop'),
      toggle(tr('拨拨念出提示', 'Bobo reads aloud'), 'voiceOn'), toggle(tr('用吉他翻页：弹 1 弦下一步，弹 6 弦回上一步，敲两下琴箱叫拨拨', 'Turn pages with the guitar: string 1 on, string 6 back, two knocks for help'), 'remote'),
      toggle(tr('跟着拍子弹时，弹错就停下来，弹对再走', 'In time: stop at a wrong note until it is right'), 'halts'), toggle(tr('戴着耳机弹（跟拍时放出节拍和旋律）', 'Playing with headphones (adds the beat and the tune when in time)'), 'headphones'),
      toggle(tr('手边没有吉他：这次先点屏幕上的弦来弹', 'No guitar at hand: tap the strings on the screen, just for now'), 'touchPlay'), toggle(tr('打开全部课程', 'Unlock every lesson'), 'unlockAll'),
      hub.mic === 'denied' ? row(tr('麦克风没有打开', 'The microphone is off'), button(tr('去打开', 'Turn it on'), () => go('mic'), { size: 13, pad: 14 })) : null,
      row(tr('断网也能用', 'Works offline'), offline),
      canInstall() ? row(tr('放到桌面，全屏打开', 'Home Screen, full screen'), button(tr('怎么放', 'How'), () => go('install'), { size: 13, pad: 14 })) : null,
      row(tr('备份进度', 'Back up progress'), window.claude ? null : button(tr('存成文件', 'Save a file'), saveFile, { color: INK.sky, size: 13, pad: 14 }), button(tr('从文件恢复', 'Restore'), () => file.click(), { color: INK.bone, ink: INK.text, size: 13, pad: 14 }), file),
      row(tr('清除进度', 'Erase progress'), erase)),
    h('p.note', tr('声音只在这台设备上分析，不录音，也不上传。麦克风能听出音对不对，但看不到用的是哪根手指，指法请大人偶尔看一眼。', 'Sound is analysed on this device only; nothing is recorded or sent. The microphone can tell which note was played but not which finger played it, so please glance at the fingering now and then.')),
    h('p.note', window.claude ? tr('进度存在这个浏览器里，换一台设备或清除浏览数据后会从头开始。', 'Progress is kept in this browser. It does not move to another device, and clearing browsing data erases it.') : installed() ? tr('所有进度都只存在这台设备上，存了两份。换设备前请先备份。', 'All progress is kept on this device only, in two copies. Back it up before you change devices.') : tr('所有进度都只存在这个浏览器里。请放到桌面，从图标打开：Safari 会清掉七天没打开过的网站的数据，但不会清掉桌面上的。', 'All progress is kept in this browser only. Put it on the Home Screen and open it there: Safari clears the data of websites not visited for seven days, but not of those on the Home Screen.')), said))
  voice.ready.then(recorded => { if (recorded.size) el.querySelector('.scroll').append(h('p.note', tr('拨拨的声音：Built with Fish Audio', "Bobo's voice: Built with Fish Audio"))) })          // asked for by the licence of the voice
  if (window.claude) el.querySelector('header').append(h('div.gap'), h('claude-share'))          // claude.ai draws its share button here
  return { el }
}
