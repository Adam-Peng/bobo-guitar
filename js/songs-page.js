// The song book and playing one song. Port of Views/SongsView.swift.
import { SONGS } from './songs.js'
import { INK, h, round, starRow, keySign, keyed, icon, mix, alpha } from './ui.js'
import { cover, scenery } from './art.js'
import { PlayStage } from './stage.js'
import { store, tr } from './store.js'
import { sheet } from './home.js'
import { results, songPiece, drill, drilled } from './lesson.js'
import { known, unmet } from './known.js'
import { LEVELS, LEVEL_COLORS, levelsOf, nextLevel, ownSongs } from './levels.js'

const TEMPOS = [0.5, 0.75, 1], paceOf = t => ({ 0.5: tr('慢', 'Slow'), 0.75: tr('中', 'Mid'), 1: tr('原速', 'Full') })[t]
/** One, two or three bars: how fast this song already goes with the beat */
const pace = done => h('span.pace', { label: tr(`跟拍 ${done}%`, `In time ${done}%`) }, icon('metronome'), TEMPOS.map(t => h('i' + (done >= t * 100 ? '.on' : ''))))

/** Four little bars, one for each level, filled by its stars */
const grades = s => { const all = levelsOf(s), n = all.reduce((a, v) => a + store.songStars(v.id), 0); return h('span.grades', { label: tr(`四个难度共 ${n} 颗星`, `${n} of 12 stars in four levels`) }, all.map((v, i) => h('i', { style: { '--c': LEVEL_COLORS[i] } }, h('b', { style: { width: store.songStars(v.id) / 3 * 100 + '%' } }))), h('span', icon('star', { color: n ? INK.sun : alpha(INK.text, 0.16) }), n || '')) }

export function songsPage(go) {
  const have = known(), own = ownSongs(), all = [...own, ...SONGS], news = new Map(all.map(s => [s, unmet(nextLevel(s), have).length])), best = s => Math.max(...levelsOf(s).map(v => store.songBeat(v.id)))
  const card = s => h('button.song' + (news.get(s) && !s.pop && !s.mine ? '.later' : ''), { onclick: () => choose(s) }, h('div.top', cover(s.picture), best(s) ? pace(best(s)) : null, news.get(s) ? h('span.fresh', { label: tr(`有 ${news.get(s)} 个新的音`, `${news.get(s)} new notes`) }, '+' + news.get(s), icon('note')) : null),
    h('div', h('b' + (tr(s.title).length > 19 ? '.long' : ''), tr(s.title)), grades(s)))
  const easy = (a, b) => a.level - b.level, pop = SONGS.filter(s => s.pop).sort(easy), rest = SONGS.filter(s => !s.pop), ready = rest.filter(s => !news.get(s)).sort(easy), later = rest.filter(s => news.get(s)).sort((a, b) => easy(a, b) || news.get(a) - news.get(b))
  const list = [...own, ...pop, ...ready, ...later], cards = list.map(card), of = some => some.map(s => cards[list.indexOf(s)]), part = (ic, text, some, first = null) => some.length || first ? [h('h2.part', icon(ic), text), h('div.grid', first, of(some))] : []
  const add = h('button.song.add', { onclick: () => go('add') }, h('span', icon('plus')), h('b', tr('加一首歌', 'Add a song')), h('small', tr('MIDI 或 MusicXML 文件', 'MIDI or MusicXML file')))
  const el = sheet(tr('曲库', 'Songs'), 'brook', () => go('home'), h('div.scroll', part('songs', tr('我的歌', 'My songs'), own, add), part('headphones', tr('流行歌', 'Pop songs'), pop), part('yes', tr('这些你都会弹', 'You know every note'), ready), part('lock', tr('里面有新的音', 'With notes you will meet'), later)))
  // With the guitar one song is marked: string 1 opens it, string 2 marks the next one, string 3 the one before.
  const sign = keySign(1), untouched = s => !levelsOf(s).some(v => store.songStars(v.id)); let at = Math.max(0, list.findIndex(s => untouched(s) && !news.get(s)))
  function mark(i, look = true) {
    delete cards[at].dataset.pluck; cards[at].classList.remove('marked')
    const c = cards[at = (i + cards.length) % cards.length]
    c.dataset.pluck = 1; c.classList.add('marked'); c.keyedAt = performance.now() / 1000; c.append(sign)
    if (look) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  el.querySelector('header').append(h('div.gap'), h('div.turner', round('back', () => mark(at - 1), tr('上一首', 'Previous song'), { size: 42, pluck: 3 }), round('next', () => mark(at + 1), tr('下一首', 'Next song'), { size: 42, pluck: 2 })))
  function choose(base) {
    const levels = levelsOf(base); let s = nextLevel(base), tempo = 1
    const shut = () => box.remove(), way = (ic, color, name, how, mode, pluck) => keyed(h('button.way', { type: 'button', label: name, onclick: () => { shut(); go('song', s, mode()) }, style: { '--c': color, '--d': mix(color, '#000000', 0.24) } }, icon(ic), h('span', h('b', name), h('small', how))), { pluck })
    const pick = t => { tempo = t; steps.forEach((b, i) => { b.classList.toggle('on', TEMPOS[i] === t); b.setAttribute('aria-checked', String(TEMPOS[i] === t)); b.replaceChildren(...[store.songBeat(s.id) >= TEMPOS[i] * 100 ? icon('yes') : null, paceOf(TEMPOS[i])].filter(Boolean)) }) }
    const steps = TEMPOS.map(t => h('button', { type: 'button', role: 'radio', onclick: () => pick(t) }))
    const speed = h('div.row.speed', h('span.with', tr('速度', 'Speed')), h('div.seg', { role: 'radiogroup', label: tr('速度', 'Speed') }, steps), keyed(h('button.turn', { type: 'button', label: tr('换速度', 'Change the speed'), onclick: () => pick(TEMPOS[(TEMPOS.indexOf(tempo) + 1) % 3]) }, icon('again')), { pluck: 5 }))
    // The four levels: the first one that has not gone well yet is chosen already. Two knocks take the next one.
    const about = h('p'), tabs = levels.map((v, i) => h('button', { type: 'button', role: 'radio', style: { '--c': LEVEL_COLORS[i] }, onclick: () => level(i) }, h('b', tr(LEVELS[i])), starRow(store.songStars(v.id), 10)))
    const choice = h('div.row.levels', h('div.four', { role: 'radiogroup', label: tr('难度', 'Level') }, tabs), keyed(h('button.turn', { type: 'button', label: tr('换难度', 'Change the level'), onclick: () => level(levels.indexOf(s) + 1) }, icon('again')), { knock: true }))
    function level(i) {
      s = levels[i % 4]
      tabs.forEach((b, k) => { b.classList.toggle('on', k === i % 4); b.setAttribute('aria-checked', String(k === i % 4)) })
      const fresh = unmet(s, have).length, n = s.chart.playable.length
      about.replaceChildren(h('span', tr(s.about) + ' · ' + (s.usesChords ? tr(`${n} 下`, `${n} strums`) : tr(`${n} 个音`, `${n} notes`))), ...(fresh ? [h('span.new', '+' + fresh, icon('note'), tr('新的', 'new'))] : []))
      pick(TEMPOS.find(t => t * 100 > store.songBeat(s.id)) ?? 1)          // at first the next speed that has not gone well yet
    }
    let sure = false
    const out = base.mine && h('button.drop', { type: 'button', label: tr('拿掉这首歌', 'Remove this song'), onclick: () => { if (!sure) { sure = true; out.append(tr('真的拿掉？', 'Really remove it?')); out.classList.add('sure') } else { store.dropSong(base.id); go('songs') } } }, icon('trash'))
    const box = h('div.veil', { onclick: e => { if (e.target === box) shut() } }, h('div.card.choose.enter', { role: 'dialog', label: tr(base.title) }, h('div.face', cover(base.picture), out || null), h('div.what', h('div.name', h('h2', tr(base.title)), h('small', tr(base.from))), choice, about,
      h('div.ways',
        way('turtle', INK.coral, tr('慢慢弹', 'Take my time'), tr('每个音都等你', 'Waits for every note'), () => ({ wait: true }), 1),
        way('headphones', INK.sky, tr('听一听', 'Listen'), tr('先听乐队弹', 'Hear the band first'), () => ({ listen: 1, band: true }), 2),
        way('drum', '#7A5BD0', tr('和乐队一起弹', 'With the band'), tr('音乐一直走，不停', 'The music plays on'), () => ({ tempo, band: true }), 3),
        way('metronome', INK.leaf, tr('跟着拍子', 'In time'), store.halts ? tr('弹错就停下来等你', 'Stops at a wrong note') : tr('只有拍子，不停', 'Just the beat'), () => ({ tempo }), 4)),
      speed),
      round('close', shut, tr('关闭', 'Close'), { color: INK.bone, size: 36, pluck: 6 })))
    level(levels.indexOf(s)); el.append(box)
  }
  return { el, start: () => mark(at, document.documentElement.classList.contains('plucks')) }
}

export function songPlay(song, mode, go, last = null) {
  const scene = ['meadow', 'brook', 'woods', 'seaside', 'desert', 'peak'][[...(song.base ?? song).id].reduce((n, c) => n + c.charCodeAt(0), 0) % 6]
  const at = paceOf(mode.tempo) ?? mode.tempo * 100 + '%', name = mode.wait ? tr('慢慢弹', 'Take my time') : mode.listen ? tr('听一听', 'Listen') : mode.band ? tr(`乐队 · ${at}`, `Band · ${at}`) : tr(`跟拍 · ${at}`, `In time · ${at}`), bar = h('i.now', h('b'))
  const head = h('header', round('close', () => go('songs'), tr('退出', 'Close'), { size: 38 }), h('h1.pill', tr(song.title)), h('div.steps', bar), song.grade ? h('div.pill.small.grade', { style: { background: LEVEL_COLORS[song.grade - 1] } }, tr(LEVELS[song.grade - 1])) : null, h('div.pill.small.sun', name)), main = h('main')
  let now = null
  const swap = next => { now?.stop?.(); now = next; main.replaceChildren(next.el); next.start?.() }
  const onProgress = p => bar.style.setProperty('--p', p), full = (tempo, band = mode.band) => () => go('song', song, band ? { tempo, band } : { tempo })
  /** From taking one's time to the beat, from the beat to the band, and then faster, one step after the other */
  function ladder(s) {
    if (mode.wait) { const t = TEMPOS.find(t => t * 100 > store.songBeat(song.id)); return s.stars >= 2 && t ? { text: tr('跟着拍子弹', 'With the beat'), act: full(t, false) } : null }
    if (s.stars === 1) return mode.tempo > 0.5 ? { text: tr('慢一点', 'Slower'), act: full(mode.tempo > 0.75 ? 0.75 : 0.5) } : null
    if (!mode.band) return { text: tr('和乐队一起', 'With the band'), ic: 'drum', act: full(mode.tempo, true) }
    return mode.tempo < 1 ? { text: tr('快一点', 'Faster'), act: full(mode.tempo < 0.75 ? 0.75 : 1) } : null
  }
  /** Two stars, nothing left to repair: there is a harder way to play the same song. */
  const higher = s => { const next = levelsOf(song)[song.grade]; return s.stars >= 2 && next ? { text: tr('下一个难度', 'Next level'), act: () => go('song', next, { wait: true }) } : null }
  function ending(s) {
    const hard = s.hardest; head.hidden = true
    swap(results({ title: tr(song.title), stars: s.stars, first: s.firstTry, count: s.beats.length, tricky: s.trickiest, outOfTune: s.outOfTune, again: play, home: () => go('songs'), tune: () => go('tuner'), beat: ladder(s), up: hard ? null : higher(s),
      drill: hard && (() => { head.hidden = false; swap(drill(songPiece(song), hard, d => { head.hidden = true; swap(drilled(d, { whole: play, home: () => go('songs') })) }, () => ending(s), bar)) }) }))
  }
  function play() {
    head.hidden = false
    const resume = last?.notes; last = null
    store.place = { at: 'song', id: song.id, mode }
    swap(new PlayStage({ ...songPiece(song), mode: mode.tempo && !mode.band && store.halts ? { ...mode, halt: true } : mode, resume, back: () => go('songs'), anew: play, onProgress }, s => {
      store.place = { at: 'songs' }
      if (mode.listen) return go('songs')
      store.finishSong(song.id, s.stars); if (mode.tempo && s.stars >= 2) store.keptBeat(song.id, mode.tempo)
      ending(s)
    }))
  }
  return { el: h('div.page.play', scenery(mode.band ? 'night' : scene), head, main), start: play, stop: () => now?.stop?.(), rest: () => now?.rest?.() }
}
