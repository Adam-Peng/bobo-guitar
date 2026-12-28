// Bobo reads every instruction aloud, for children who do not read yet. Lines are recorded ahead of time (voice/*.m4a, listed in
// voice/index.json); the browser's own voice only steps in for a line without a recording.
import { hub } from './audio.js'
import { store, tr } from './store.js'
import { fileOf } from './lines.js'

const at = f => new URL(`../voice/${f}`, import.meta.url)

/** The most natural of the device's voices. Apple lists comic ones such as Albert or Bubbles first. */
function best(voices) {
  const points = v => (/premium|siri|natural/i.test(v.name) ? 40 : /enhanced|google|online/i.test(v.name) ? 30 : 0) + (/\b(Ava|Zoe|Samantha|Allison|Susan|Nicky|Aria|Jenny|Lili|Yue|Tingting)\b/i.test(v.name) ? 20 : 0) + (v.default ? 5 : 0)
    - (/Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Grandma|Grandpa|Rocko|Shelley|Sandy|Flo|Eddy|Reed/i.test(v.name) ? 50 : 0)
  return voices.sort((a, b) => points(b) - points(a))[0]
}

class Voice {
  get speaking() { return !!this.busy }
  set speaking(on) { if (on !== this.busy) { this.busy = on; hub.talking(on) } }
  constructor() {
    this.turn = 0; this.sounds = new Map()
    this.ready = fetch(at('index.json')).then(r => r.ok ? r.json() : []).then(a => new Set(a), () => new Set())
  }
  /** Phones let a page speak only after a touch has asked for it once. */
  unlock() { if (this.unlocked || !window.speechSynthesis) return; this.unlocked = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u) }

  async say(line) {
    this.stop()
    const text = Array.isArray(line) ? tr(line) : line, language = store.language, turn = this.turn
    if (!store.voiceOn || !text) return
    const file = fileOf(text, language), over = () => { if (turn === this.turn) { this.speaking = false; hub.forget() } }      // do not grade the tail of Bobo's own voice
    this.speaking = true
    if ((await this.ready).has(file) && hub.ctx) {
      try {
        if (!this.sounds.has(file)) this.sounds.set(file, await hub.ctx.decodeAudioData(await (await fetch(at(file + '.m4a'))).arrayBuffer()))
        if (turn !== this.turn) return
        this.playing = hub.add(this.sounds.get(file), hub.now(), 1)
        const gone = this.playing.s.onended
        this.playing.s.onended = () => { gone?.(); over() }
        return
      } catch (e) { console.warn('Recording', file, e) }
    }
    if (turn !== this.turn) return
    if (!window.speechSynthesis) { this.speaking = false; return }
    const u = new SpeechSynthesisUtterance(text), lang = language === 'zh' ? 'zh-CN' : 'en-US'
    u.lang = lang; u.rate = 0.92; u.pitch = 1.18
    const v = best(speechSynthesis.getVoices().filter(x => x.lang.replace('_', '-') === lang)); if (v) u.voice = v
    u.onend = u.onerror = over
    this.utterance = u                                 // some browsers forget an utterance that nobody holds
    speechSynthesis.speak(u)
  }
  stop() {
    this.turn++; this.speaking = false
    if (this.playing) { try { this.playing.s.stop() } catch { /* over */ } this.playing = null }
    if (window.speechSynthesis?.speaking) speechSynthesis.cancel()
  }
}
export const voice = new Voice()
