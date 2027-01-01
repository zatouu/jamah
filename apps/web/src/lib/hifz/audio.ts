/**
 * Audio verset par verset — la moitié de la mémorisation pour qui apprend par l'oreille.
 * Source : CDN Islamic Network (répartiteur public des récitations, usage libre non commercial),
 * numérotation globale du verset (1 à 6236). Un seul élément audio partagé. Une file est
 * lue comme un flux continu (stream.ts) ; verset seul et navigateurs sans Media Source :
 * lecture simple du fichier.
 *
 * Trois modes d'écoute : le verset seul, la file continue (sourate ou chaîne mémorisée,
 * avancement automatique), et la boucle — du verset isolé comme de la file entière.
 */

import indexData from '@/content/quran/index.json'
import { RecitationStream, streamSupported } from './stream'

export type ReciterId = 'ar.husary' | 'ar.alafasy' | 'ar.minshawi' | 'ar.abdurrahmaansudais' | 'ar.hudhaify'

// debit par recitateur : le CDN ne publie pas les memes encodages pour tous —
// Sudais n'existe pas en 128 kbps (403 mesure), il est servi en 192.
export const RECITERS: Array<{ id: ReciterId; name: string; bitrate: 64 | 128 | 192 }> = [
  { id: 'ar.husary', name: 'Mahmoud Khalil al-Husary', bitrate: 128 },
  { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy', bitrate: 128 },
  { id: 'ar.minshawi', name: 'Mohamed Siddiq al-Minshawi', bitrate: 128 },
  { id: 'ar.abdurrahmaansudais', name: 'Abdurrahman as-Sudais', bitrate: 192 },
  // le récitateur de l'enregistrement bilingue original — avec lui, le mode arabe+français
  // reproduit l'expérience exacte Houdhaifi/Leclerc diffusée partout (vidéos, lenoblecoran)
  { id: 'ar.hudhaify', name: 'Ali al-Houdhaifi', bitrate: 128 },
]

/** Husary : récitation mesurée et précise — la référence pédagogique pour le ḥifẓ. */
export const DEFAULT_RECITER: ReciterId = 'ar.husary'

const RECITER_KEY = 'jamah-hifz-reciter'
const RATE_KEY = 'jamah-hifz-rate'
const MODE_KEY = 'jamah-audio-mode'

/* ---------- langue d'écoute : arabe, français, ou alterné ---------- */

/**
 * Mode d'écoute de la lecture coranique. `ar` : récitation seule (comportement
 * historique). `fr` : la traduction française lue par Youssouf Leclerc (traduction
 * Hamidullah révisée du Complexe du Roi Fahd — le texte même affiché par la liseuse),
 * découpée verset par verset et hébergée sur le site. `arfr` : chaque verset en arabe
 * puis sa traduction — l'expérience de l'enregistrement original Houdhaifi/Leclerc.
 */
export type AudioMode = 'ar' | 'fr' | 'arfr'

export function loadAudioMode(): AudioMode {
  if (typeof window === 'undefined') return 'ar'
  const saved = window.localStorage.getItem(MODE_KEY)
  return saved === 'fr' || saved === 'arfr' ? saved : 'ar'
}

export function saveAudioMode(mode: AudioMode): void {
  if (typeof window !== 'undefined') window.localStorage.setItem(MODE_KEY, mode)
}

/** URL du verset en français — fichiers statiques servis par le site lui-même (CORS naturel). */
export function frenchAudioUrl(globalAyah: number): string {
  return `/audio-fr/${globalAyah}.mp3`
}

/**
 * La file d'écoute selon le mode : inchangée en arabe, remplacée par les versets
 * français en mode `fr`, entrelacée arabe/français verset par verset en mode `arfr`.
 * Les entrées non reconnues sont conservées telles quelles.
 */
export function queueForMode(arabicUrls: string[], mode: AudioMode): string[] {
  if (mode === 'ar') return arabicUrls
  const frenchOf = (url: string): string | null => {
    const parsed = parseAudioUrl(url)
    if (!parsed || parsed.basmala || !parsed.global) return null
    return frenchAudioUrl(parsed.global)
  }
  if (mode === 'fr') return arabicUrls.map((u) => frenchOf(u) ?? u)
  return arabicUrls.flatMap((u) => {
    const fr = frenchOf(u)
    return fr ? [u, fr] : [u]
  })
}

/** Mode d'une file existante — les files sont auto-descriptives (reprise de session comprise). */
export function queueModeOf(urls: string[]): AudioMode {
  const french = urls.filter((u) => parseAudioUrl(u)?.fr).length
  if (!french) return 'ar'
  return french === urls.length ? 'fr' : 'arfr'
}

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
  const bitrate = RECITERS.find((r) => r.id === reciter)?.bitrate ?? 128
  return `https://cdn.islamic.network/quran/audio/${bitrate}/${reciter}/${globalAyah}.mp3`
}

/**
 * Basmala récitée en ouverture de sourate, par récitateur — fichiers propres servis
 * par le site (extrait de la Fatiha, vérifiés : la basmala seule, sans istiʿādha).
 * Les fichiers verset par verset n'ont pas de basmala — structurel, elle n'est pas
 * un verset numéroté (sauf Fatiha) — sans insertion la lecture démarre à froid.
 */
export function basmalaAudioUrl(reciter: string): string {
  return `/audio-fr/basmala-${reciter}.mp3`
}

/** Sourates sans basmala insérée : la 1 (elle EST le verset 1) et la 9 (pas de basmala). */
const BASMALA_LESS = new Set([1, 9])

/**
 * Insère la basmala récitée en tête de chaque sourate commencée dans une file
 * d'url arabes — l'ouverture que toute récitation complète attend. Une url de
 * verset 1 précédée d'un verset d'une autre sourate (ou du début de file) marque
 * une ouverture. Le récitateur est lu dans les url elles-mêmes.
 */
export function withBasmalas(surahIndex: Array<{ surah: number; verseCount: number }>, arabicUrls: string[]): string[] {
  const out: string[] = []
  let prevSurah: number | null = null
  for (const url of arabicUrls) {
    const parsed = parseAudioUrl(url)
    const info = parsed && !parsed.basmala ? verseForGlobalAyah(surahIndex, parsed.global) : null
    if (parsed && info && info.verse === 1 && !BASMALA_LESS.has(info.surah) && info.surah !== prevSurah) {
      out.push(basmalaAudioUrl(parsed.reciter))
    }
    prevSurah = info?.surah ?? prevSurah
    out.push(url)
  }
  return out
}

/**
 * Dossiers du miroir everyayah.com : mêmes récitations que le CDN, servies avec CORS —
 * indispensable pour découper et assembler les versets dans le navigateur.
 */
const EVERYAYAH_FOLDER: Record<ReciterId, string> = {
  'ar.husary': 'Husary_128kbps',
  'ar.alafasy': 'Alafasy_128kbps',
  'ar.minshawi': 'Minshawy_Murattal_128kbps',
  'ar.abdurrahmaansudais': 'Abdurrahmaan_As-Sudais_192kbps',
  'ar.hudhaify': 'Hudhaify_128kbps',
}

export function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

/** URL du même verset sur le miroir CORS — source du flux continu. */
export function streamUrlFor(
  surahIndex: Array<{ surah: number; verseCount: number }>,
  reciter: string,
  globalAyah: number
): string | null {
  const folder = EVERYAYAH_FOLDER[reciter as ReciterId]
  const info = verseForGlobalAyah(surahIndex, globalAyah)
  if (!folder || !info) return null
  return `https://everyayah.com/data/${folder}/${pad3(info.surah)}${pad3(info.verse)}.mp3`
}

/** Retrouve la sourate et le verset d'un numero global (1–6236) — inverse de globalAyahNumber. */
export function verseForGlobalAyah(
  surahIndex: Array<{ surah: number; verseCount: number }>,
  globalAyah: number
): { surah: number; verse: number } | null {
  if (!Number.isInteger(globalAyah) || globalAyah < 1) return null
  let before = 0
  for (const meta of [...surahIndex].sort((a, b) => a.surah - b.surah)) {
    if (globalAyah <= before + meta.verseCount) return { surah: meta.surah, verse: globalAyah - before }
    before += meta.verseCount
  }
  return null
}

/** Numero global extrait d'une url audio du CDN, ou null. */
export function globalAyahFromUrl(url: string): number | null {
  const m = url.match(/\/(\d+)\.mp3$/)
  return m ? Number(m[1]) : null
}

/**
 * La sourate qui suit, sous forme d'url audio : si `afterGlobal` est le dernier verset
 * de sa sourate et qu'une sourate suivante existe, retourne toutes les url de celle-ci —
 * la base de la lecture en continu (playlist). Null sinon : fin de chaine memorisee,
 * milieu de sourate ou fin du Coran.
 */
export function continuationUrls(
  surahIndex: Array<{ surah: number; verseCount: number }>,
  reciter: string,
  afterGlobal: number
): string[] | null {
  const info = verseForGlobalAyah(surahIndex, afterGlobal)
  if (!info) return null
  const meta = surahIndex.find((x) => x.surah === info.surah)
  if (!meta || info.verse < meta.verseCount || info.surah >= 114) return null
  const nextMeta = surahIndex.find((x) => x.surah === info.surah + 1)
  if (!nextMeta) return null
  const base = globalAyahNumber(surahIndex, nextMeta.surah, 1)
  if (!base) return null
  return withBasmalas(surahIndex, Array.from({ length: nextMeta.verseCount }, (_, i) => verseAudioUrl(reciter, base + i)))
}

/**
 * La sourate voisine sous forme d'url audio — la base du saut direct (double-tap) :
 * toutes les url de la sourate `direction` apres celle qui contient `fromGlobal`.
 * Null aux bornes du Coran ou pour un numero invalide.
 */
export function surahJumpUrls(
  surahIndex: Array<{ surah: number; verseCount: number }>,
  reciter: string,
  fromGlobal: number,
  direction: 1 | -1
): string[] | null {
  const info = verseForGlobalAyah(surahIndex, fromGlobal)
  if (!info) return null
  const meta = surahIndex.find((x) => x.surah === info.surah + direction)
  if (!meta) return null
  const base = globalAyahNumber(surahIndex, meta.surah, 1)
  if (!base) return null
  return withBasmalas(surahIndex, Array.from({ length: meta.verseCount }, (_, i) => verseAudioUrl(reciter, base + i)))
}

/* ---------- vitesse de lecture ---------- */

/** Vitesses proposées — 0,75 pour la répétition difficile, 1,25 et 1,5 pour la révision. */
export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5] as const

/** Vitesse suivante dans le cycle (repli sur 1 si la valeur est inconnue). */
export function nextRate(current: number): number {
  const i = (PLAYBACK_RATES as readonly number[]).indexOf(current)
  return PLAYBACK_RATES[(i + 1) % PLAYBACK_RATES.length] ?? 1
}

export function loadRate(): number {
  if (typeof window === 'undefined') return 1
  const saved = Number(window.localStorage.getItem(RATE_KEY))
  return (PLAYBACK_RATES as readonly number[]).includes(saved) ? saved : 1
}


/* ---------- reprise de la file audio ---------- */

const SESSION_KEY = 'jamah-audio-session'
type StoredSession = { urls: string[]; index: number; continuation: boolean; time: number; closed: boolean; ts: number }
let sessionRestored = false
let pendingTime = 0
let lastTimeSave = 0

function readSession(): StoredSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? 'null') as StoredSession | null
    if (!raw || !Array.isArray(raw.urls) || !raw.urls.length) return null
    if (!Number.isInteger(raw.index) || raw.index < 0 || raw.index >= raw.urls.length) return null
    return raw
  } catch { return null }
}

function persistSession(closed = false): void {
  if (typeof window === 'undefined' || !queue || currentUrl === null) return
  try {
    const session: StoredSession = {
      urls: queue,
      index: queueIndex,
      continuation,
      time: Math.max(0, Math.min(stream ? stream.verseTime : el?.currentTime ?? 0, 24 * 3600)),
      closed,
      ts: Date.now(),
    }
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch { /* stockage plein ou prive : la lecture continue simplement sans reprise */ }
}

function restoreSession(): void {
  if (sessionRestored || typeof window === 'undefined') return
  sessionRestored = true
  const saved = readSession()
  if (!saved || saved.closed) return
  queue = saved.urls
  queueIndex = saved.index
  continuation = saved.continuation
  currentUrl = queue[queueIndex]
  pendingTime = saved.time
  refreshSnapshot()
}

function applyPendingTime(a: HTMLAudioElement): void {
  if (!pendingTime) return
  const time = pendingTime
  pendingTime = 0
  const seek = () => { if (!Number.isNaN(a.duration) && time < a.duration) a.currentTime = time }
  if (a.readyState >= 1) seek()
  else a.addEventListener('loadedmetadata', seek, { once: true })
}

/* ---------- file d'attente : logique pure ---------- */

/**
 * Verset suivant dans une file continue : index+1, 0 si la boucle est active
 * en fin de file, null quand la file est terminée.
 */
export function nextQueueIndex(length: number, index: number, loop: boolean): number | null {
  if (index + 1 < length) return index + 1
  return loop && length > 0 ? 0 : null
}

/* ---------- lecteur partagé, observable ---------- */

type Listener = () => void

let el: HTMLAudioElement | null = null
let currentUrl: string | null = null
let queue: string[] | null = null
let queueIndex = 0
/** Flux continu de la file en cours ; null en lecture simple. */
let stream: RecitationStream | null = null
/** Le flux a échoué pour cette file : lecture simple jusqu'à la prochaine demande. */
let streamFailed = false
let continuation = false
let loop = false
let rate = 1
const listeners = new Set<Listener>()

/** Recuperateur et sourate a partir d'une url audio — CDN arabe ou fichier français du site. */
function parseAudioUrl(url: string): { reciter: string; global: number; fr: boolean; basmala?: boolean } | null {
  const b = url.match(/audio-fr\/basmala-([\w.]+)\.mp3$/)
  if (b) return { reciter: b[1], global: 0, fr: false, basmala: true }
  const m = url.match(/audio\/(?:64|128|192)\/([^/]+)\/(\d+)\.mp3$/)
  if (m) return { reciter: m[1], global: Number(m[2]), fr: false }
  const f = url.match(/audio-fr\/(\d+)\.mp3$/)
  if (f) return { reciter: 'fr.leclerc', global: Number(f[1]), fr: true }
  return null
}

/**
 * Prolonge la file avec la sourate suivante quand elle se termine en fin de sourate —
 * la lecture continue d'ensemble. Sans effet pour les chaines de memorisation
 * (continuation non demandee) ni en fin de Coran.
 */
function extendQueue(): boolean {
  if (!queue || !continuation) return false
  const last = parseAudioUrl(queue[queue.length - 1])
  if (!last) return false
  // la continuation est construite en arabe puis transformée selon le mode de la file —
  // une file française ou alternée se prolonge dans le même mode, la même voix pour l'arabe
  const mode = queueModeOf(queue)
  const arabicVoice = queue.map((u) => parseAudioUrl(u)).find((p) => p && !p.fr)?.reciter ?? last.reciter
  const more = continuationUrls(indexData, arabicVoice === 'fr.leclerc' ? DEFAULT_RECITER : arabicVoice, last.global)
  if (!more) return false
  queue = [...queue, ...queueForMode(more, mode)]
  return true
}

export type AudioSnapshot = {
  active: boolean
  index: number
  length: number
  url: string | null
  playing: boolean
  /** piste courante dans tous les modes — verset seul compris ; null si rien n'a ete lance */
  current: string | null
  loop: boolean
  rate: number
  continuation: boolean
}

let snapshot: AudioSnapshot = { active: false, index: 0, length: 0, url: null, playing: false, current: null, loop: false, rate: 1, continuation: false }

function refreshSnapshot() {
  const playing = !!el && !el.paused && !el.ended
  const next: AudioSnapshot = {
    active: queue !== null,
    index: queueIndex,
    length: queue?.length ?? 0,
    url: queue ? currentUrl : null,
    playing,
    current: currentUrl,
    loop,
    rate,
    continuation: queue !== null && continuation,
  }
  if (
    snapshot.active !== next.active ||
    snapshot.index !== next.index ||
    snapshot.length !== next.length ||
    snapshot.url !== next.url ||
    snapshot.playing !== next.playing ||
    snapshot.current !== next.current ||
    snapshot.loop !== next.loop ||
    snapshot.rate !== next.rate
  ) {
    snapshot = next
  }
}

function emit() {
  persistSession()
  refreshSnapshot()
  for (const fn of listeners) fn()
}

function applyRate() {
  if (!el) return
  // un changement de source remet la vitesse à defaultPlaybackRate
  el.defaultPlaybackRate = rate
  el.playbackRate = rate
}

/** Indice qui suit dans la file — boucle et sourate suivante comprises. */
function followingIndex(index: number): number | null {
  if (!queue) return null
  const next = nextQueueIndex(queue.length, index, loop)
  return next === null && extendQueue() ? index + 1 : next
}

function streamUrlAt(index: number): string | null {
  const url = queue?.[index]
  const parsed = url ? parseAudioUrl(url) : null
  if (!parsed) return null
  // les fichiers servis par le site même (versets français, basmala) — CORS naturel, pas de miroir
  if (parsed.fr || parsed.basmala) return url ?? null
  return streamUrlFor(indexData, parsed.reciter, parsed.global)
}

function setIndex(index: number): void {
  if (!queue) return
  queueIndex = index
  currentUrl = queue[index]
}

function closeStream(): void {
  stream?.close()
  stream = null
}

function startStream(a: HTMLAudioElement): void {
  const time = pendingTime
  pendingTime = 0
  stream = new RecitationStream(a, {
    sourceAt: streamUrlAt,
    nextIndex: followingIndex,
    onIndex: (index) => {
      setIndex(index)
      emit()
    },
    onFail: (index, at) => {
      const wasPlaying = !a.paused || a.ended
      stream = null
      streamFailed = true
      setIndex(index)
      pendingTime = at
      if (wasPlaying) playCurrent()
      else emit()
    },
  }, queueIndex, time)
}

function playCurrent() {
  const a = shared()
  if (!a || !currentUrl) return
  closeStream()
  if (queue && !streamFailed && streamSupported() && streamUrlAt(queueIndex)) {
    startStream(a)
  } else {
    if (a.src !== currentUrl) a.src = currentUrl
    applyPendingTime(a)
    a.loop = loop && !queue
  }
  applyRate()
  void a.play().catch(() => {})
  emit()
}

function wireElement(): HTMLAudioElement {
  const a = new Audio()
  a.preload = 'auto'
  for (const ev of ['play', 'playing', 'pause', 'ended', 'error', 'waiting']) {
    a.addEventListener(ev, emit)
  }
  a.addEventListener('timeupdate', () => {
    const now = Date.now()
    if (now - lastTimeSave > 5000) {
      lastTimeSave = now
      persistSession()
    }
  })
  a.addEventListener('ended', () => {
    if (!queue) return
    const next = stream ? null : followingIndex(queueIndex)
    if (next === null) {
      closeStream()
      queue = null
      emit()
      return
    }
    setIndex(next)
    playCurrent()
  })
  return a
}

function shared(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null
  if (!el) el = wireElement()
  return el
}

export function subscribeAudio(fn: Listener): () => void {
  restoreSession()
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function isPlayingVerse(url: string): boolean {
  return currentUrl === url && !!el && !el.paused && !el.ended
}

export function isLooping(): boolean {
  return loop
}

export function getRate(): number {
  return rate
}

/** État du lecteur — instantané stable, partagé entre abonnés React. */
export function queueState(): AudioSnapshot {
  return snapshot
}

/** Saute au verset precedent ou suivant de la file en cours — en fin de sourate,
 *  le suivant ouvre la sourate suivante quand la continuation est active. */
export function skipInQueue(direction: 1 | -1): void {
  if (!queue) return
  if (direction === 1 && queueIndex + 1 >= queue.length) extendQueue()
  // en mode alterné chaque verset occupe deux positions (arabe puis français) :
  // le saut vise le verset différent suivant, pas la moitié du verset en cours
  const globalAt = (i: number) => (queue && parseAudioUrl(queue[i] ?? '')?.global) ?? null
  let target = queueIndex + direction
  if (direction === 1) {
    while (target < queue.length && globalAt(target) !== null && globalAt(target) === globalAt(queueIndex)) target += 1
  } else {
    while (target >= 0 && globalAt(target) !== null && globalAt(target) === globalAt(queueIndex)) target -= 1
    // se placer au début du groupe du verset visé (sa moitié arabe en mode alterné)
    while (target > 0 && globalAt(target - 1) !== null && globalAt(target - 1) === globalAt(target)) target -= 1
  }
  if (target < 0) {
    // lecture continue du Coran : le precedent en tout debut de file ouvre la fin
    // de la sourate precedente — la playlist est ouverte dans les deux sens
    if (continuation && currentUrl) {
      const parsed = parseAudioUrl(currentUrl)
      const arabic = parsed && surahJumpUrls(indexData, parsed.reciter, parsed.global, -1)
      const urls = arabic && queueForMode(arabic, queueModeOf(queue ?? arabic))
      if (urls) playQueue(urls, urls.length - 1, true)
    }
    return
  }
  if (target >= queue.length) return
  queueIndex = target
  currentUrl = queue[queueIndex]
  playCurrent()
}

/**
 * Saute directement a la sourate precedente ou suivante — le double-tap du bouton
 * de navigation. Reserve a l'ecoute du Coran (continuation active) : les chaines
 * de memorisation n'ont pas de frontiere de sourate. La file est reconstruite sur
 * la sourate cible avec continuation — elle se prolonge ensuite toute seule.
 * Retourne vrai si le saut a eu lieu.
 */
export function skipSurah(direction: 1 | -1): boolean {
  if (!queue || !continuation || !currentUrl) return false
  const parsed = parseAudioUrl(currentUrl)
  if (!parsed) return false
  const arabic = surahJumpUrls(indexData, parsed.reciter, parsed.global, direction)
  if (!arabic) return false
  playQueue(queueForMode(arabic, queueModeOf(queue)), 0, true)
  return true
}

/** Lit un verset seul (sort de toute file en cours). Le refus d'autoplay est ignoré :
 *  l'utilisateur tapera le bouton d'écoute, toujours visible. */
export function playVerse(url: string): void {
  if (!shared()) return
  queue = null
  currentUrl = url
  playCurrent()
}

/**
 * Lance une écoute continue — sourate entière ou chaîne mémorisée.
 * `continueBeyond` prolonge en sourate suivante en fin de file (playlist) :
 * pour la lecture du Coran, jamais pour les chaînes de mémorisation.
 */
export function playQueue(urls: string[], startIndex = 0, continueBeyond = false): void {
  if (!shared() || urls.length === 0) return
  streamFailed = false
  queue = urls
  continuation = continueBeyond
  queueIndex = Math.min(Math.max(startIndex, 0), urls.length - 1)
  const saved = startIndex === 0 ? readSession() : null
  if (saved) {
    const savedUrl = saved.urls[saved.index]
    const resumeIndex = urls.indexOf(savedUrl)
    if (resumeIndex >= 0) {
      queueIndex = resumeIndex
      pendingTime = saved.time
    }
  }
  currentUrl = queue[queueIndex]
  playCurrent()
}

export function pauseVerse(): void {
  el?.pause()
  emit()
}

/** Reprend la lecture en pause, fichier ou file inchangés. */
export function resumePlayback(): void {
  const a = shared()
  if (!a || !currentUrl) return
  if (queue && !stream) {
    if (a.src === currentUrl) pendingTime = a.currentTime
    playCurrent()
    return
  }
  if (!stream) {
    if (a.src !== currentUrl) a.src = currentUrl
    applyPendingTime(a)
  }
  applyRate()
  void a.play().catch(() => {})
  emit()
}

/** Arrêt complet : la file est abandonnée et la piste oubliée — plus rien a reprendre. */
export function stopPlayback(): void {
  persistSession(true)
  closeStream()
  queue = null
  currentUrl = null
  if (el) {
    el.pause()
    el.removeAttribute('src')
    el.load()
  }
  emit()
}

/** Bascule lecture/pause pour un verset donné. */
export function toggleVerse(url: string): void {
  if (isPlayingVerse(url)) {
    pauseVerse()
  } else if (currentUrl === url && el && el.paused) {
    resumePlayback()
  } else {
    playVerse(url)
  }
}

/** Active ou coupe la boucle — verset isolé comme file entière. */
export function setLoop(value: boolean): void {
  loop = value
  if (el) el.loop = loop && !queue
  void stream?.refreshAhead()
  emit()
}

export function toggleLoop(): void {
  setLoop(!loop)
}

/** Change la vitesse de lecture, appliquée immédiatement et persistée. */
export function setRate(value: number): void {
  rate = value
  if (typeof window !== 'undefined') window.localStorage.setItem(RATE_KEY, String(value))
  applyRate()
  emit()
}

export function cycleRate(): void {
  setRate(nextRate(rate))
}

/** À l'ouverture de l'application : restaure la vitesse persistée. */
export function initAudioPreferences(): void {
  rate = loadRate()
}
