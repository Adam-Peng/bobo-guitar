// Installed pages are seldom opened anew; mostly they come back from the background. So each time that happens the page asks sw.js
// for a new version, and starts again with it as soon as nobody is playing. Nothing is lost: every page keeps its place.
import { store } from './store.js'

const LONG = 600                                   // away for ten minutes: then even a half-finished lesson may start again at its "Welcome back"
let ready = false, looked = -1e9, left = 0

/** `free()` says whether starting again would disturb nobody. */
export function keepNew(registration, free) {
  const ask = () => new Promise(done => {
    const sw = navigator.serviceWorker.controller, wire = new MessageChannel()
    if (!sw || navigator.onLine === false) return done(false)
    wire.port1.onmessage = e => done(e.data.ready); setTimeout(done, 60e3, false)
    sw.postMessage({ look: true }, [wire.port2])
  })
  async function look(long = false) {
    if (document.hidden || performance.now() - looked < 30e3 && !long) return
    const from = looked = performance.now()
    registration.update().catch(() => {})
    ready = await ask() || ready
    if (ready && (free() || long && performance.now() - from < 4000)) restart()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now()
    else look(left > 0 && Date.now() - left > LONG * 1000)
  })
  window.addEventListener('online', () => look())
  setInterval(look, 1800e3, false); setTimeout(look, 5000, false)
}
/** For the moments between two pages: is a new version waiting? */
export const waiting = () => ready
export function restart() {
  // Should a new version ever fail to start, do not try forever.
  try { if (Date.now() - (sessionStorage.restarted ?? 0) < 60e3) return false; sessionStorage.restarted = Date.now() } catch { return false }
  store.write(); store.copy()
  location.reload()
  return true
}
