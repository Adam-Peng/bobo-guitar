// What the child has already learned, and so which songs hold nothing new.
import { LESSONS } from './course.js'
import { store } from './store.js'

export function known() {
  const have = new Set()
  for (const l of LESSONS) if (store.stars(l.id)) for (const s of l.stages) if (s.kind === 'meet') have.add(s.spot.midi); else if (s.kind === 'meetChord') have.add(s.chord)
  for (const [m, r] of Object.entries(store.saved.notes)) if (r.asked >= 3) have.add(Number(m))
  return have
}
/** The notes and chords of a song that were never met */
export const unmet = (song, have = known()) => [...new Set(song.chart.playable.flatMap(b => b.cue.spot || b.cue.pair ? b.cue.spots.map(s => s.midi) : b.cue.chord.id))].filter(k => !have.has(k))
