// Modelo do service worker. vite-plugin.ts preenche as duas constantes no build.
const VERSION = '__VERSION__'
const FILES = ['__FILES__']

const PREFIX = 'poker-range-chart-'
const CACHE = PREFIX + VERSION
const INDEX = self.registration.scope

self.addEventListener('install', (event) => {
  // "reload" ignora o cache HTTP, para nunca guardar arquivos de versões misturadas.
  const requests = FILES.map((file) => new Request(new URL(file, self.registration.scope), { cache: 'reload' }))
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE))
      .then((old) => Promise.all(old.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

// A versão nova espera até a pessoa aceitar a atualização.
self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  const target = request.mode === 'navigate' ? INDEX : request
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(target, { ignoreVary: true }))
      .then((cached) => cached ?? fetch(request)),
  )
})
