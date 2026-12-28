// Works without a network and brings itself up to date. files.json names every file with a fingerprint (stamp.py writes it at
// each commit). A new version is fetched beside the old one and checked, and only then used, whole: never half of each.
const CACHE = 'bobo', LIST = 'files.json', NEXT = 'next.json', PATIENCE = 2500
const scope = self.registration.scope, key = (path, print) => `${scope}${path}?v=${print}`
const json = x => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } })
const kept = async name => (await (await caches.open(CACHE)).match(scope + name))?.json() ?? null
let list = null, looking = null, resting = null
const current = async () => list ??= await kept(LIST)

/** Fetches what is not here yet, and accepts only exactly what was announced. */
async function bring(path, print) {
  const cache = await caches.open(CACHE), k = key(path, print)
  if (await cache.match(k)) return
  const r = await fetch(k, { cache: 'no-cache', signal: AbortSignal.timeout(30000) }), body = await r.arrayBuffer()
  const got = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
  if (!r.ok || got !== print) throw Error('Not the announced file: ' + path)
  await cache.put(k, new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') ?? '' } }))
}
/** Is there a new version? True once all of it is here, waiting for the next time the page opens. */
const look = () => looking ??= (async () => {
  const r = await fetch(scope + LIST, { cache: 'no-cache', signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw Error('No list of files')
  const fresh = await r.json(), cache = await caches.open(CACHE)
  if (JSON.stringify(fresh) === JSON.stringify(await current())) { await cache.delete(scope + NEXT); return false }
  await Promise.all(Object.entries(fresh.files).map(f => bring(...f)))
  await cache.put(scope + NEXT, json(fresh))
  return true
})().finally(() => { looking = null })
/** From now on the new version counts. */
async function use() {
  const next = await kept(NEXT), cache = await caches.open(CACHE)
  if (!next) return
  await cache.put(scope + LIST, json(next)); await cache.delete(scope + NEXT)
  list = next
}
/** Afterwards, in the background: Bobo's recordings, and away with what no version needs any more. */
const rest = () => resting ??= (async () => {
  const now = await current(), cache = await caches.open(CACHE), todo = Object.entries(now?.voice ?? {})
  if (!now) return
  let all = true
  const lane = async () => { for (let f; (f = todo.shift());) await bring(...f).catch(() => { all = false }) }
  await Promise.all([lane(), lane(), lane(), lane()])
  const next = await kept(NEXT), needed = new Set([scope + LIST, scope + NEXT, ...[now, next].filter(Boolean).flatMap(l => Object.entries({ ...l.files, ...l.voice }).map(f => key(...f)))])
  for (const { url } of await cache.keys()) if (!needed.has(url) && (all || !url.includes('.m4a'))) await cache.delete(url)          // an old recording is better than none
})().catch(() => {}).finally(() => { resting = null })

self.addEventListener('install', e => e.waitUntil((async () => {
  await look()
  if (!(await current())) await use()          // a page that is open now keeps its own version until it opens again
  self.skipWaiting()
})()))
self.addEventListener('activate', e => e.waitUntil(self.clients.claim().then(rest)))
self.addEventListener('message', e => { if (e.data?.look) e.waitUntil(look().catch(() => false).then(ready => e.ports[0]?.postMessage({ ready }))) })

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || !(url.origin + url.pathname).startsWith(scope)) return
  const path = (url.origin + url.pathname).slice(scope.length) || 'index.html', opening = e.request.mode === 'navigate'
  if (path === LIST || opening && path !== 'index.html') return
  e.respondWith((async () => {
    if (opening) {
      // Opened with a network: the newest version at once. A network that does not answer soon is as good as none.
      if (navigator.onLine !== false && await current()) { const found = look().catch(() => {}); e.waitUntil(found); await Promise.race([found, new Promise(r => setTimeout(r, PATIENCE))]) }
      await use()
    }
    const now = await current(), cache = await caches.open(CACHE), print = now?.files[path] ?? now?.voice[path]
    return print && await cache.match(key(path, print)) || fetch(e.request).catch(async err => {
      const old = path.endsWith('.m4a') && await cache.match(scope + path, { ignoreSearch: true })
      if (old) return old
      throw err
    })
  })())
  if (opening) e.waitUntil(new Promise(r => setTimeout(r, 4000)).then(rest))          // when the page has settled
})
