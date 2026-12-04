// Service worker. The build fills in the version and the list of files (scripts/service-worker.mjs).
const VERSION = '__VERSION__'
const FILES = __FILES__
const CACHE = `chessreview-${VERSION}`

self.addEventListener('install', (event) => {
  // Everything the application needs is stored at once, so analysis works without a network.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('chessreview-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

// A new version waits until the user agrees, so a running analysis is never cut off.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  // Requests to Chess.com and Lichess always go to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const known = FILES.includes(url.pathname)
  if (!known && request.mode !== 'navigate') return
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(known ? url.pathname : '/index.html'))
      // A response that came through a redirect may not answer a page load, so it is copied.
      .then((cached) => (cached?.redirected ? new Response(cached.body, cached) : (cached ?? fetch(request)))),
  )
})
