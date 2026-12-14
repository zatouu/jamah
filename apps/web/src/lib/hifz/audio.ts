/**
 * Audio verset par verset — la moitié de la mémorisation pour qui apprend par l'oreille.
 * Source : CDN Islamic Network (répartiteur public des récitations, usage libre non commercial),
 * numérotation globale du verset (1 à 6236). Un seul élément audio partagé : deux versets
 * ne se recouvrent jamais.
 */

export type ReciterId = 'ar.husary' | 'ar.alafasy' | 'ar.minshawi'

export const RECITERS: Array<{ id: ReciterId; name: string }> = [
  { id: 'ar.husary', name: 'Mahmoud Khalil al-Husary' },
  { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy' },
  { id: 'ar.minshawi', name: 'Mohamed Siddiq al-Minshawi' },
]

/** Husary : récitation mesurée et précise — la référence pédagogique pour le ḥifẓ. */
export const DEFAULT_RECITER: ReciterId = 'ar.husary'

const RECITER_KEY = 'jamah-hifz-reciter'

export function loadReciter(): ReciterId {
  if (typeof window === 'undefined') return DEFAULT_RECITER
  const saved = window.localStorage.getItem(RECITER_KEY)
  return RECITERS.some((r) => r.id === saved) ? (saved as ReciterId) : DEFAULT_RECITER
}

export function saveReciter(id: ReciterId): void {
  if (typeof window !== 'undefined') window.localStorage.setItem(RECITER_KEY, id)
}

/** Numéro global du verset (1–6236) à partir de la table des sourates. */
export function globalAyahNumber(
  surahIndex: Array<{ surah: number; verseCount: number }>,
  surah: number,
  verse: number
): number | null {
  const meta = surahIndex.find((s) => s.surah === surah)
  if (!meta || verse < 1 || verse > meta.verseCount) return null
  const before = surahIndex.filter((s) => s.surah < surah).reduce((acc, s) => acc + s.verseCount, 0)
  return before + verse
}

export function verseAudioUrl(reciter: string, globalAyah: number): string {
  return `https://cdn.islamic.network/quran/audio/128/${reciter}/${globalAyah}.mp3`
}

/* ---------- lecteur partagé, observable ---------- */

type Listener = () => void

let el: HTMLAudioElement | null = null
let currentUrl: string | null = null
const listeners = new Set<Listener>()

function emit() {
  for (const fn of listeners) fn()
}

function shared(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null
  if (!el) {
    el = new Audio()
    el.preload = 'auto'
    for (const ev of ['play', 'playing', 'pause', 'ended', 'error', 'waiting']) {
      el.addEventListener(ev, emit)
    }
  }
  return el
}

export function subscribeAudio(fn: Listener): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function isPlayingVerse(url: string): boolean {
  return currentUrl === url && !!el && !el.paused && !el.ended
}

/** Cap des versets gardés hors-ligne (une longue sourate et plus). */
const MAX_OFFLINE_AUDIO = 300

/**
 * Met le fichier complet en cache hors-ligne — depuis la page, en no-cors.
 * C'est volontairement ici et non dans le service worker : les éléments média
 * mobiles chargent par requêtes Range (réponses 206 partielles), que la Cache API
 * refuse de stocker. Un fetch simple récupère le fichier entier, stockable et
 * servi tel quel par le SW ensuite — y compris hors-ligne.
 */
export function cacheVerseOffline(url: string): void {
  if (typeof window === 'undefined' || !('caches' in window)) return
  void (async () => {
    try {
      const cache = await caches.open('jamah-audio')
      if (await cache.match(url)) return
      const response = await fetch(url, { mode: 'no-cors' })
      if (!response.ok && response.type !== 'opaque') return
      await cache.put(url, response)
      const keys = await cache.keys()
      for (let i = 0; i < keys.length - MAX_OFFLINE_AUDIO; i++) await cache.delete(keys[i])
    } catch {
      // hors-ligne ou refus réseau : silencieux — l'écoute en ligne prime
    }
  })()
}

/** Lit un verset (remplace toute écoute en cours). Le refus d'autoplay est ignoré :
 *  l'utilisateur tapera le bouton d'écoute, toujours visible. */
export function playVerse(url: string): void {
  const a = shared()
  if (!a) return
  currentUrl = url
  if (a.src !== url) a.src = url
  void a.play().catch(() => {})
  cacheVerseOffline(url)
  emit()
}

export function pauseVerse(): void {
  el?.pause()
  emit()
}

/** Bascule lecture/pause pour un verset donné. */
export function toggleVerse(url: string): void {
  if (isPlayingVerse(url)) {
    pauseVerse()
  } else {
    playVerse(url)
  }
}
