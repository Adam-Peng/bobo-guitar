// Works without a network, yet always prefers the newest version: a refresh is enough to get an update.
const CACHE = 'bobo'
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'voice/index.json',
  ...['art', 'audio', 'course', 'ear-worker', 'ear', 'echo', 'games', 'home', 'icons', 'lesson', 'lines', 'main', 'music', 'neck', 'parents', 'session', 'songs-page', 'songs', 'stage', 'store', 'synth', 'tap', 'tuning', 'ui', 'voice'].map(f => `js/${f}.js`)]

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE)
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))
  self.skipWaiting()
})()))
self.addEventListener('activate', e => e.waitUntil(self.clients.claim().then(recordings)))

/** Bobo's recordings are fetched in the background; their names change whenever their words do, so old ones can go. */
async function recordings() {
  try {
    const cache = await caches.open(CACHE), wanted = new Set((await (await fetch('voice/index.json', { cache: 'no-cache' })).json()).map(f => new URL(`voice/${f}.m4a`, self.registration.scope).href))
    for (const r of await cache.keys()) if (r.url.endsWith('.m4a')) { if (wanted.has(r.url)) wanted.delete(r.url); else await cache.delete(r) }
    for (const url of wanted) { const r = await fetch(url); if (r.ok) await cache.put(url, r) }
  } catch { /* no network now; next time */ }
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return
  const key = e.request.mode === 'navigate' ? './' : url.origin + url.pathname
  if (url.pathname.endsWith('voice/index.json')) e.waitUntil(recordings())          // asked for at every start: new recordings arrive by themselves
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), kept = await cache.match(key)
    if (kept && url.pathname.endsWith('.m4a')) return kept
    const fresh = fetch(e.request.mode === 'navigate' ? url.href : e.request, { cache: 'no-cache' }).then(r => { if (r.ok && r.status === 200) cache.put(key, r.clone()); return r })
    if (!kept) return fresh
    fresh.catch(() => {})
    // A network that does not answer soon is as good as none.
    return Promise.race([fresh, new Promise((_, no) => setTimeout(no, 2500))]).then(r => r.ok ? r : kept, () => kept)
  })())
})
