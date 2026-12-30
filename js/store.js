// Everything the app remembers. It stays in this browser, on this device: no server is involved. Every change is written at
// once to localStorage, and a moment later to IndexedDB as a second copy. Copies are only ever merged upwards, so neither a
// lost copy, a second open tab nor an old backup file can take progress away.
import { LESSONS } from './course.js'

const KEY = 'bobo' + (/[?&]as=(\w+)/.exec(globalThis.location?.search)?.[1] ?? '')       // ?as=2 keeps a test apart from the real progress
const fresh = () => ({
  name: '', language: null, welcomed: false, lefty: false, thinOnTop: false, usesPick: true, voiceOn: true, unlockAll: false, skin: 1, headphones: false, remote: true, halts: true, knowsKeys: false, hat: '', hatsSeen: 0,
  lessonStars: {}, songStars: {}, songBeat: {}, notes: {}, seconds: {}, best: {}, songs: {}, delay: null, place: null, cleared: 0,
})
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The second copy. */
const second = {
  open() { return this.db ??= new Promise((ok, no) => { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore('all'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error) }) },
  async run(mode, f) { const db = await this.open(); return new Promise((ok, no) => { const r = f(db.transaction('all', mode).objectStore('all')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) },
  read() { return this.run('readonly', s => s.get('saved')).catch(() => null) },
  write(x) { return this.run('readwrite', s => s.put(x, 'saved')).catch(() => {}) },
}

class Store {
  constructor() {
    this.saved = fresh()
    this.watchers = new Set()
    let first = null
    try { first = JSON.parse(localStorage.getItem(KEY)) } catch { /* unreadable, or a private window */ }
    if (first) Object.assign(this.saved, first)
    delete this.saved.touchPlay          // was saved once, and left a guitar unheard for good
    this.empty = !first
    this.ready = globalThis.indexedDB ? second.read().then(x => { if (x) { this.merge(x); this.empty = false } }) : Promise.resolve()
    // Another open tab has saved something.
    globalThis.addEventListener?.('storage', e => { if (e.key === KEY && e.newValue) try { this.merge(JSON.parse(e.newValue), true, false) } catch { /* not ours */ } })
    for (const k of ['place', 'name', 'welcomed', 'lefty', 'thinOnTop', 'usesPick', 'voiceOn', 'unlockAll', 'skin', 'headphones', 'remote', 'halts', 'knowsKeys', 'hat', 'hatsSeen', 'delay'])
      Object.defineProperty(this, k, { get: () => this.saved[k], set: v => this.change(s => { s[k] = v }) })
  }
  /** Playing by touching the screen counts only until the page is opened again: with a guitar at hand Bobo has to listen. */
  get touchPlay() { return !!this.touching }
  set touchPlay(on) { this.touching = !!on; for (const w of this.watchers) w() }
  change(edit) {
    edit(this.saved)
    this.pending ??= Promise.resolve().then(() => this.write())          // all changes of one moment together
    for (const w of this.watchers) w()
  }
  write() {
    this.pending = null
    try { localStorage.setItem(KEY, JSON.stringify(this.saved)) } catch { /* full or blocked */ }
    if (globalThis.indexedDB) { clearTimeout(this.copying); this.copying = setTimeout(() => this.copy(), 500) }
  }
  copy() { clearTimeout(this.copying); return globalThis.indexedDB ? second.write(JSON.parse(JSON.stringify(this.saved))) : Promise.resolve() }

  /** Take in another copy. Of every star, record and minute the larger one stays. */
  merge(other, settings = !this.saved.welcomed, keep = true) {
    if (!other || typeof other !== 'object' || (other.cleared || 0) < this.saved.cleared) return
    if ((other.cleared || 0) > this.saved.cleared) this.saved = Object.assign(fresh(), other)          // it was erased on purpose since
    const s = this.saved, hats = Math.max(s.hatsSeen || 0, other.hatsSeen || 0)
    if (settings) for (const [k, v] of Object.entries(other)) if (k in s && v !== null && typeof v !== 'object') s[k] = v
    s.hatsSeen = hats
    for (const k of ['lessonStars', 'songStars', 'songBeat', 'seconds', 'best']) for (const [id, v] of Object.entries(other[k] || {})) if (Number.isFinite(v)) s[k][id] = Math.max(s[k][id] || 0, v)
    for (const [m, r] of Object.entries(other.notes || {})) if (r?.asked > (s.notes[m]?.asked || 0)) s.notes[m] = { asked: r.asked, first: r.first }
    for (const [id, song] of Object.entries(other.songs || {})) if (!(id in s.songs) || !song) s.songs[id] = song          // one that was taken out (0) stays out
    s.place ??= other.place ?? null
    // Two open tabs must not keep answering each other: what came from the other tab is saved with the next change here.
    if (keep) this.change(() => {}); else for (const w of this.watchers) w()
  }
  /** How far the piece has come that is being learned right now. */
  keepNotes(marks) { if (this.saved.place) this.change(s => { s.place.notes = marks }) }

  get language() { return this.saved.language ?? 'en' }          // English first; Chinese is in the settings
  set language(v) { this.change(s => { s.language = v }) }

  stars(lesson) { return this.saved.lessonStars[lesson] || 0 }
  songStars(song) { return this.saved.songStars[song] || 0 }
  get totalStars() { return [...Object.values(this.saved.lessonStars), ...Object.values(this.saved.songStars)].reduce((a, b) => a + b, 0) }
  finishLesson(id, stars) { this.change(s => { s.lessonStars[id] = Math.max(s.lessonStars[id] || 0, stars) }) }
  finishSong(id, stars) { this.change(s => { s.songStars[id] = Math.max(s.songStars[id] || 0, stars) }) }

  /** Songs the family has added, see import.js */
  addSongs(list) { const at = Date.now().toString(36), ids = list.map((_, i) => `mine-${at}${i || ''}`); this.change(s => { list.forEach((x, i) => { s.songs[ids[i]] = { ...x, added: Date.now() + i } }) }); return ids }
  dropSong(id) { this.change(s => { s.songs[id] = 0; if (s.place?.id?.startsWith(id)) s.place = null }) }

  /** The fastest tempo, in percent, at which a song has gone well together with the beat */
  songBeat(id) { return this.saved.songBeat[id] || 0 }
  keptBeat(id, tempo) { this.change(s => { s.songBeat[id] = Math.max(s.songBeat[id] || 0, Math.round(tempo * 100)) }) }

  /** The first lesson that is not finished yet. */
  get current() { return LESSONS.find(l => !this.stars(l.id)) || LESSONS[LESSONS.length - 1] }
  get allDone() { return LESSONS.every(l => this.stars(l.id)) }
  isOpen(l) { return this.unlockAll || this.stars(l.id) > 0 || l.id === this.current.id }

  best(game) { return this.saved.best[game] || 0 }
  record(game, score) { this.change(s => { s.best[game] = Math.max(s.best[game] || 0, score) }) }

  // How each note is going

  played(midi, first) {
    this.change(s => {
      const r = s.notes[midi] || { asked: 0, first: 0 }
      r.asked++; if (first) r.first++
      if (r.asked > 40) { r.asked = Math.floor(r.asked * 3 / 4); r.first = Math.floor(r.first * 3 / 4) }     // recent playing counts more
      s.notes[midi] = r
    })
  }
  /** 0...1, or null before there is enough to judge. */
  mastery(midi) { const r = this.saved.notes[midi]; return r && r.asked >= 3 ? r.first / r.asked : null }
  get knownNotes() {
    const k = Object.entries(this.saved.notes).filter(([, r]) => r.asked >= 2).map(([m]) => Number(m)).sort((a, b) => a - b)
    return k.length >= 2 ? k : [55, 59, 64]
  }

  // Practice time

  practised(sec) { if (sec > 0) this.change(s => { const k = dayKey(new Date()); s.seconds[k] = (s.seconds[k] || 0) + sec }) }
  minutes(daysAgo) { const d = new Date(); d.setDate(d.getDate() - daysAgo); return (this.saved.seconds[dayKey(d)] || 0) / 60 }
  get streak() { let n = this.minutes(0) >= 1 ? 1 : 0; for (let day = 1; this.minutes(day) >= 1; day++) n++; return n }

  reset() {
    const { language, name, lefty, usesPick, skin, thinOnTop, voiceOn, headphones, remote, halts, delay, songs } = this.saved
    this.saved = Object.assign(fresh(), { language, name, lefty, usesPick, skin, thinOnTop, voiceOn, headphones, remote, halts, delay, songs, welcomed: true, cleared: Date.now() })
    this.change(() => {})
  }
}

export const store = new Store()
/** The text in the chosen language: tr(['中文', 'English']) or tr('中文', 'English'). */
export const tr = (zh, en) => Array.isArray(zh) ? zh[store.language === 'zh' ? 0 : 1] : store.language === 'zh' ? zh : en
