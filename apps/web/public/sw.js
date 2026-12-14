/* Service worker Jamah — hors-ligne de base.
   Stratégies : statique (_next, icônes) cache-first ; pages network-first
   avec repli cache (les textes lus restent consultables hors-ligne) ;
   API de recherche : réseau seul. */
const VERSION = 'jamah-v4'
const STATIC_CACHE = `${VERSION}-static`
const PAGES_CACHE = `${VERSION}-pages`
const AUDIO_CACHE = 'jamah-audio'
const MAX_PAGES = 120

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(['/offline.html', '/icons/icon-192.png', '/icons/icon-512.png'])).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('jamah-v') && !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  )
})

function trimCache(cache, max) {
  return cache.keys().then((keys) => {
    if (keys.length <= max) return undefined
    return cache.delete(keys[0]).then(() => trimCache(cache, max))
  })
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  // audio des versets (CDN de récitation) : sert le cache s'il existe, sinon passe
  // au réseau SANS toucher la réponse. Les navigateurs mobiles chargent le média
  // par requêtes Range — les réponses partielles 206 ne sont ni stockables (la
  // Cache API les refuse) ni recomposables, et toute copie/interception d'écriture
  // coince le chargement. Le cache est alimenté en fichiers complets par la page
  // (fetch no-cors à la première écoute) et servi ici tel quel — y compris hors-ligne.
  if (url.hostname === 'cdn.islamic.network' && url.pathname.includes('/audio/')) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then((cache) => cache.match(request).then((hit) => hit || fetch(request)))
    )
    return
  }

  if (url.origin !== self.location.origin) return

  // recherche et API : réseau seul
  if (url.pathname.startsWith('/api/')) return

  // assets statiques fingerprintés : cache-first
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/cms-assets/')) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      }))
    )
    return
  }

  // navigations : network-first, repli sur la version en cache si hors-ligne
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(PAGES_CACHE).then((cache) => {
              cache.put(request, copy)
              trimCache(cache, MAX_PAGES)
            })
          }
          return response
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('/offline.html')))
    )
  }
})
