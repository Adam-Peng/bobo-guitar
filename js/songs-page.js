// The song book and playing one song. Port of Views/SongsView.swift.
import { SONGS } from './songs.js'
import { INK, h, button, round, starRow, keySign } from './ui.js'
import { cover, scenery } from './art.js'
import { PlayStage } from './stage.js'
import { store, tr } from './store.js'
import { sheet } from './home.js'
import { results, songPiece } from './lesson.js'

export function songsPage(go) {
  const card = s => h('button.song', { onclick: () => choose(s) }, cover(s.picture), h('div', h('b' + (tr(s.title).length > 19 ? '.long' : ''), tr(s.title)), h('div.row', h('span.level', { label: tr(`难度 ${s.level}`, `Level ${s.level}`) }, [1, 2, 3, 4, 5].map(i => h('i' + (i <= s.level ? '.on' : '')))), starRow(store.songStars(s.id), 11))))
  const list = [...SONGS].sort((a, b) => a.level - b.level), cards = list.map(card)
  const el = sheet(tr('曲库', 'Songs'), 'brook', () => go('home'), h('div.scroll', h('div.grid', cards)))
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
    const shut = () => box.remove(), play = mode => { shut(); go('song', s, mode) }
    const box = h('div.veil', { onclick: e => { if (e.target === box) shut() } }, h('div.card.choose.enter', { role: 'dialog', label: tr(s.title) }, cover(s.picture), h('div.what', h('h2', tr(s.title)), h('p', tr(s.from)),
      button(tr('听一听', 'Listen'), () => play({ listen: 1 }), { ic: 'headphones', color: INK.sky, size: 16, pluck: 2 }), button(tr('慢慢弹，等我弹对', 'Take my time'), () => play({ wait: true }), { ic: 'turtle', size: 16, pluck: 1 }),
      h('div.row', h('span', tr('跟着拍子', 'In time')), [[0.5, tr('慢', 'Slow')], [0.75, tr('中', 'Mid')], [1, tr('原速', 'Full')]].map(([tempo, t], i) => button(t, () => play({ tempo }), { color: INK.leaf, size: 14, pad: 13, pluck: 3 + i })))),
      round('close', shut, tr('关闭', 'Close'), { color: INK.bone, size: 36, pluck: 6 })))
    el.append(box)
  }
  return { el, start: () => mark(at) }
}

export function songPlay(song, mode, go, last = null) {
  const scene = ['meadow', 'brook', 'woods', 'seaside', 'desert', 'peak'][[...song.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 6]
  const name = mode.wait ? tr('慢慢弹', 'Take my time') : mode.listen ? tr('听一听', 'Listen') : tr(`跟拍 ${mode.tempo * 100}%`, `In time ${mode.tempo * 100}%`)
  const head = h('header', round('close', () => go('songs'), tr('退出', 'Close'), { size: 38 }), h('h1.pill', tr(song.title)), h('div.gap'), h('div.pill.small.sun', name)), main = h('main')
  let now = null
  const swap = next => { now?.stop?.(); now = next; main.replaceChildren(next.el); next.start?.() }
  function play() {
    head.hidden = false
    const resume = last?.notes; last = null
    store.place = { at: 'song', id: song.id, mode }
    swap(new PlayStage({ ...songPiece(song), mode, resume, back: () => go('songs') }, s => {
      store.place = { at: 'songs' }
      if (mode.listen) return go('songs')
      store.finishSong(song.id, s.stars); head.hidden = true
      swap(results({ title: tr(song.title), stars: s.stars, first: s.firstTry, count: s.beats.length, tricky: s.trickiest, outOfTune: s.outOfTune, again: () => play(), home: () => go('songs') }))
    }))
  }
  return { el: h('div.page.play', scenery(scene), head, main), start: play, stop: () => now?.stop?.() }
}
