// "Add a song": the family opens a MIDI or MusicXML file, says which line is the tune, and has it in the song book in four levels.
import { INK, h, button, icon, timers } from './ui.js'
import { bobo } from './art.js'
import { store, tr } from './store.js'
import { sheet } from './home.js'
import { hub } from './audio.js'
import { Chart } from './music.js'
import { read, ranked, songsFrom } from './import.js'

/** What somebody has chosen instead of written music, told by its first bytes, so that the page can say what to look for. */
async function kindOf(file) {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer()), t = String.fromCharCode(...b)
  if (t.startsWith('%PDF') || t.startsWith('\x89PNG') || b[0] === 0xff && b[1] === 0xd8 || /ftyp(heic|mif1)/.test(t)) return 'picture'
  if (t.startsWith('ID3') || b[0] === 0xff && (b[1] & 0xe0) === 0xe0 || /^(OggS|fLaC)|^.{4}ftyp|^RIFF.{4}WAVE/s.test(t)) return 'sound'
  return ''
}

// Named kinds let the iPad open its files at once instead of asking for photos or the camera first. PDF is among them so that Bobo can say what to do with one;
// the last one means any file: the iPad does not know .musicxml and .mxl and would not let them be chosen.
const KINDS = '.mid,.midi,.kar,.musicxml,.mxl,.xml,audio/midi,audio/x-midi,application/xml,text/xml,application/pdf,application/octet-stream'
export function addSong(go) {
  const clock = timers(), hold = h('div.results'), leave = () => { quiet(); go('songs') }
  const input = h('input', { type: 'file', id: 'song-file', hidden: true, accept: KINDS, onchange: () => { const f = input.files[0]; input.value = ''; if (f) open(f) } }), choose = (text, o) => button(text, () => { hub.start(); input.click() }, { ic: 'file', ...o })
  const quiet = () => { clock.clear(); hub.silence() }
  const panel = (...kids) => { hold.replaceChildren(h('div.card.panel.adding.enter', ...kids)) }

  function begin(trouble = null) {
    panel(h('div.row.hello', bobo(84, trouble ? 'thinking' : 'happy'), h('div', h('h2', trouble ?? tr('你想弹哪首歌？', 'Which song do you want to play?')),
      h('p', tr('选一个 MIDI 或 MusicXML 文件，我来找出旋律，改成你弹得到的音，还会分成四个难度。', 'Choose a MIDI or MusicXML file. I find the tune, put it where your fingers can reach it, and make all four levels.')))),
      choose(tr('选文件', 'Choose a file'), { size: 20 }),
      h('p.hint', tr('文件名结尾是 .mid、.musicxml 或 .mxl。乐谱网站上可以买到喜欢的歌，自己用 MuseScore 之类的软件写的也行。', 'It ends in .mid, .musicxml or .mxl. Sheet music shops sell them for many songs, and programs such as MuseScore can save one.')),
      h('p.hint', icon('lock'), tr('文件只在这台设备上读，哪儿都不会发。', 'The file is read on this device only and is never sent anywhere.')))
  }
  async function open(file) {
    quiet()
    let music, lines
    try {
      if (file.size > 12e6) throw Error('too large')
      music = await read(file); lines = ranked(music).slice(0, 4)
      if (!lines.length) throw Error('no notes')
    } catch {
      const kind = await kindOf(file).catch(() => '')
      return begin(kind === 'picture' ? tr('这是图片或 PDF，我还看不懂。', 'That is a picture or a PDF. I cannot read those yet.') : kind === 'sound' ? tr('这是录音，我需要写好的音符。', 'That is a recording. I need the written notes.') : tr('这个文件里我没找到音符。', 'I found no notes in that file.'))
    }
    let made = null, at = 0, playing = false
    const title = h('input', { type: 'text', id: 'song-title', value: music.title, maxLength: 60, label: tr('歌名', 'Name of the song') }), count = h('p.hint')
    const hear = () => {
      quiet(); hub.start(); playing = true; draw()
      const s = made[0], beats = new Chart(s.text).playable, spb = 60 / s.bpm, from = hub.now() + 0.15
      let last = 0
      for (const b of beats) { const t = (b.start - beats[0].start) * spb; if (t > 11) break; hub.playMidi(b.cue.spot.midi, from + t, 0.5); last = t + b.length * spb }
      clock.after(last + 0.4, () => { playing = false; draw() })
    }
    const pick = i => { at = i; try { made = songsFrom(music, lines[i]) } catch { made = null } if (made) hear(); else { quiet(); playing = false; draw() } }
    const rows = lines.map((t, i) => h('button.line', { type: 'button', role: 'radio', onclick: () => at === i && playing ? (quiet(), playing = false, draw()) : pick(i) }, h('i'), h('b', t.name.trim() || tr(`第 ${i + 1} 行`, `Line ${i + 1}`)), h('small', tr(`${t.notes.length} 个音`, `${t.notes.length} notes`))))
    const ok = button(tr('加到我的歌', 'Add to my songs'), () => { quiet(); store.addSongs(made.map(s => ({ ...s, title: title.value.trim() || music.title }))); go('songs') }, { ic: 'check', size: 19 })
    function draw() {
      rows.forEach((b, i) => { b.classList.toggle('on', i === at); b.setAttribute('aria-checked', String(i === at)); b.firstChild.replaceChildren(icon(i === at && playing ? 'pause' : 'speaker')) })
      ok.disabled = !made
      count.textContent = !made ? tr('这一行音太少，换一行试试。', 'Too few notes in this line. Try another one.') : made.length > 1 ? tr(`有点长，我把它分成 ${made.length} 段，一段一段弹。`, `It is long, so I made ${made.length} parts of it, one for each day.`) : tr(`共 ${new Chart(made[0].text).playable.length} 个音，四个难度都有。`, `${new Chart(made[0].text).playable.length} notes, in all four levels.`)
    }
    try { made = songsFrom(music, lines[0]) } catch { /* another line may do */ }
    panel(title, h('p.dark', lines.length > 1 ? tr('哪一行是旋律？点一下听听看。', 'Which line is the tune? Tap one to hear it.') : tr('点一下听听看。', 'Tap to hear it.')), h('div.lines', { role: 'radiogroup', label: tr('旋律', 'The tune') }, rows), count, h('div.row', choose(tr('换个文件', 'Another file'), { color: INK.bone, ink: INK.text, size: 15 }), ok))
    draw()
  }
  begin()
  return { el: sheet(tr('加一首歌', 'Add a song'), 'brook', leave, h('div.scroll', hold), input), stop: quiet }
}
