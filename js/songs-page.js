// The song book and playing one song. Port of Views/SongsView.swift.
import { SONGS } from './songs.js'
import { INK, h, button, round, starRow, keySign, keyed, icon, mix } from './ui.js'
import { cover, scenery } from './art.js'
import { PlayStage } from './stage.js'
import { store, tr } from './store.js'
import { sheet } from './home.js'
import { results, songPiece, drill, drilled } from './lesson.js'
import { known, unmet } from './known.js'

const TEMPOS = [0.5, 0.75, 1], paceOf = t => ({ 0.5: tr('慢', 'Slow'), 0.75: tr('中', 'Mid'), 1: tr('原速', 'Full') })[t]
/** One, two or three bars: how fast this song already goes with the beat */
const pace = id => h('span.pace', { label: tr(`跟拍 ${store.songBeat(id)}%`, `In time ${store.songBeat(id)}%`) }, icon('metronome'), TEMPOS.map(t => h('i' + (store.songBeat(id) >= t * 100 ? '.on' : ''))))

export function songsPage(go) {
  const have = known(), news = new Map(SONGS.map(s => [s, unmet(s, have).length]))
  const card = s => h('button.song' + (news.get(s) ? '.later' : ''), { onclick: () => choose(s) }, h('div.top', cover(s.picture), store.songBeat(s.id) ? pace(s.id) : null, news.get(s) ? h('span.fresh', { label: tr(`有 ${news.get(s)} 个新的音`, `${news.get(s)} new notes`) }, '+' + news.get(s), icon('note')) : null),
    h('div', h('b' + (tr(s.title).length > 19 ? '.long' : ''), tr(s.title)), h('div.row', h('span.level', { label: tr(`难度 ${s.level}`, `Level ${s.level}`) }, [1, 2, 3, 4, 5].map(i => h('i' + (i <= s.level ? '.on' : '')))), starRow(store.songStars(s.id), 12))))
  const ready = SONGS.filter(s => !news.get(s)).sort((a, b) => a.level - b.level), later = SONGS.filter(s => news.get(s)).sort((a, b) => a.level - b.level || news.get(a) - news.get(b))
  const list = [...ready, ...later], cards = list.map(card), part = (ic, text, from, to) => from === to ? [] : [h('h2.part', icon(ic), text), h('div.grid', cards.slice(from, to))]
  const el = sheet(tr('曲库', 'Songs'), 'brook', () => go('home'), h('div.scroll', part('yes', tr('这些你都会弹', 'You know every note'), 0, ready.length), part('lock', tr('里面有新的音', 'With notes you will meet'), ready.length, list.length)))
  // With the guitar one song is marked: string 1 opens it, string 2 marks the next one, string 3 the one before.
  const sign = keySign(1); let at = Math.max(0, list.findIndex(s => !store.songStars(s.id)))
  function mark(i) {
    delete cards[at].dataset.pluck; cards[at].classList.remove('marked')
    const c = cards[at = (i + cards.length) % cards.length]
    c.dataset.pluck = 1; c.classList.add('marked'); c.keyedAt = performance.now() / 1000; c.append(sign)
    c.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  el.querySelector('header').append(h('div.gap'), h('div.turner', round('back', () => mark(at - 1), tr('上一首', 'Previous song'), { size: 42, pluck: 3 }), round('next', () => mark(at + 1), tr('下一首', 'Next song'), { size: 42, pluck: 2 })))
  function choose(s) {
    const shut = () => box.remove(), way = (ic, color, name, how, mode, pluck) => keyed(h('button.way', { type: 'button', label: name, onclick: () => { shut(); go('song', s, mode()) }, style: { '--c': color, '--d': mix(color, '#000000', 0.24) } }, icon(ic), h('span', h('b', name), h('small', how))), { pluck })
    // The speed for playing in time: at first the next one that has not gone well yet
    let tempo = TEMPOS.find(t => t * 100 > store.songBeat(s.id)) ?? 1
    const pick = t => { tempo = t; steps.forEach((b, i) => { b.classList.toggle('on', TEMPOS[i] === t); b.setAttribute('aria-checked', String(TEMPOS[i] === t)) }) }
    const steps = TEMPOS.map(t => h('button', { type: 'button', role: 'radio', onclick: () => pick(t) }, store.songBeat(s.id) >= t * 100 ? icon('yes') : null, paceOf(t)))
    const speed = h('div.row.speed', h('span.with', tr('速度', 'Speed')), h('div.seg', { role: 'radiogroup', label: tr('速度', 'Speed') }, steps), keyed(h('button.turn', { type: 'button', label: tr('换速度', 'Change the speed'), onclick: () => pick(TEMPOS[(TEMPOS.indexOf(tempo) + 1) % 3]) }, icon('again')), { pluck: 5 }))
    pick(tempo)
    const box = h('div.veil', { onclick: e => { if (e.target === box) shut() } }, h('div.card.choose.enter', { role: 'dialog', label: tr(s.title) }, cover(s.picture), h('div.what', h('h2', tr(s.title)), h('p', tr(s.from)),
      h('div.ways',
        way('turtle', INK.coral, tr('慢慢弹', 'Take my time'), tr('每个音都等你', 'Waits for every note'), () => ({ wait: true }), 1),
        way('headphones', INK.sky, tr('听一听', 'Listen'), tr('先听乐队弹', 'Hear the band first'), () => ({ listen: 1, band: true }), 2),
        way('drum', '#7A5BD0', tr('和乐队一起弹', 'With the band'), tr('音乐一直走，不停', 'The music plays on'), () => ({ tempo, band: true }), 3),
        way('metronome', INK.leaf, tr('跟着拍子', 'In time'), store.halts ? tr('弹错就停下来等你', 'Stops at a wrong note') : tr('只有拍子，不停', 'Just the beat'), () => ({ tempo }), 4)),
      speed),
      round('close', shut, tr('关闭', 'Close'), { color: INK.bone, size: 36, pluck: 6 })))
    el.append(box)
  }
  return { el, start: () => mark(at) }
}

export function songPlay(song, mode, go, last = null) {
  const scene = ['meadow', 'brook', 'woods', 'seaside', 'desert', 'peak'][[...song.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 6]
  const at = paceOf(mode.tempo) ?? mode.tempo * 100 + '%', name = mode.wait ? tr('慢慢弹', 'Take my time') : mode.listen ? tr('听一听', 'Listen') : mode.band ? tr(`乐队 · ${at}`, `Band · ${at}`) : tr(`跟拍 · ${at}`, `In time · ${at}`), bar = h('i.now', h('b'))
  const head = h('header', round('close', () => go('songs'), tr('退出', 'Close'), { size: 38 }), h('h1.pill', tr(song.title)), h('div.steps', bar), h('div.pill.small.sun', name)), main = h('main')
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
  function ending(s) {
    const hard = s.hardest; head.hidden = true
    swap(results({ title: tr(song.title), stars: s.stars, first: s.firstTry, count: s.beats.length, tricky: s.trickiest, outOfTune: s.outOfTune, again: play, home: () => go('songs'), tune: () => go('tuner'), beat: ladder(s),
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
