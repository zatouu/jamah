/* Service worker Jamah — hors-ligne de base.
   Stratégies : statique (_next, icônes) cache-first ; pages network-first
   avec repli cache (les textes lus restent consultables hors-ligne) ;
   API de recherche : réseau seul. */
const VERSION = 'jamah-v4'
const STATIC_CACHE = `${VERSION}-static`
const PAGES_CACHE = `${VERSION}-pages`
const AUDIO_CACHE = 'jamah-audio'
const MAX_PAGES = 220
const LAUNCH = '/fr?app=1'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(['/offline.html', '/offline.js', '/icons/icon-192.png', '/icons/icon-512.png'])).then(() => self.skipWaiting())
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

async function storePage(url, response) {
  if (!response.ok || response.redirected || !response.headers.get('content-type')?.includes('text/html')) return
  const cache = await caches.open(PAGES_CACHE)
  await cache.put(url, response)
  await trimCache(cache, MAX_PAGES)
}

const local = (path) => new URL(path, self.location.origin).origin === self.location.origin
const warmed = new Set()
async function remember({ path, locale, assets }) {
  const cache = await caches.open(STATIC_CACHE)
  if (/^(fr|ar|en)$/.test(locale)) await cache.put(LAUNCH, new Response(locale))
  // La première visite précède l'installation du worker.
  const files = assets.filter((url) => local(url) && new URL(url).pathname.startsWith('/_next/static/') && !warmed.has(url))
  const tasks = files.map(async (url) => {
    warmed.add(url)
    if (!(await cache.match(url))) await cache.add(url)
  })
  if (path && local(path) && /^\/(fr|ar|en)(\/|$)/.test(path)) {
    const pages = await caches.open(PAGES_CACHE)
    if (!(await pages.match(path, { ignoreVary: true }))) {
      tasks.push(fetch(path, { headers: { Accept: 'text/html' } }).then((response) => storePage(path, response)))
    }
  }
  await Promise.allSettled(tasks)
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'visited') event.waitUntil(remember(event.data))
})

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
  if (url.pathname === '/offline.js' || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/cms-assets/')) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then(async (response) => {
        if (response.ok && response.status !== 206) {
          const cache = await caches.open(STATIC_CACHE)
          await cache.put(request, response.clone()).catch(() => {})
        }
        return response
      }))
    )
    return
  }

  // navigations : network-first, repli sur la version en cache si hors-ligne
  if (request.mode === 'navigate') {
    if (url.pathname + url.search === LAUNCH) {
      event.respondWith(caches.match(LAUNCH).then(async (hit) =>
        Response.redirect(new URL(`/${hit ? await hit.text() : 'fr'}`, self.location.origin))))
      return
    }
    const response = fetch(request)
    event.waitUntil(response.then((res) => storePage(request.url, res.clone())).catch(() => {}))
    event.respondWith(
      response.catch(async () => {
        const pages = await caches.open(PAGES_CACHE)
        return (await pages.match(request, { ignoreVary: true })) || caches.match('/offline.html')
      })
    )
  }
})
