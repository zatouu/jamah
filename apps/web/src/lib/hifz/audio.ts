/**
 * Audio verset par verset — la moitié de la mémorisation pour qui apprend par l'oreille.
 * Source : CDN Islamic Network (répartiteur public des récitations, usage libre non commercial),
 * numérotation globale du verset (1 à 6236). Un seul élément audio partagé : deux versets
 * ne se recouvrent jamais.
 *
 * Trois modes d'écoute : le verset seul, la file continue (sourate ou chaîne mémorisée,
 * avancement automatique), et la boucle — du verset isolé comme de la file entière.
 */

import indexData from '@/content/quran/index.json'

export type ReciterId = 'ar.husary' | 'ar.alafasy' | 'ar.minshawi' | 'ar.abdurrahmaansudais'

// debit par recitateur : le CDN ne publie pas les memes encodages pour tous —
// Sudais n'existe pas en 128 kbps (403 mesure), il est servi en 192.
export const RECITERS: Array<{ id: ReciterId; name: string; bitrate: 64 | 128 | 192 }> = [
  { id: 'ar.husary', name: 'Mahmoud Khalil al-Husary', bitrate: 128 },
  { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy', bitrate: 128 },
  { id: 'ar.minshawi', name: 'Mohamed Siddiq al-Minshawi', bitrate: 128 },
  { id: 'ar.abdurrahmaansudais', name: 'Abdurrahman as-Sudais', bitrate: 192 },
]

/** Husary : récitation mesurée et précise — la référence pédagogique pour le ḥifẓ. */
export const DEFAULT_RECITER: ReciterId = 'ar.husary'

const RECITER_KEY = 'jamah-hifz-reciter'
const RATE_KEY = 'jamah-hifz-rate'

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

/* ---------- rognage des silences — la fluidité de la récitation continue ---------- */

/**
 * Dossiers du miroir everyayah.com par récitateur : les fichiers y sont identiques
 * à l'octet au CDN islamic.network (vérifié par content-length sur les 4 éditions),
 * mais servis avec Access-Control-Allow-Origin — ce que le CDN ne fait pas. C'est
 * ce qui permet de les DÉCODER dans le navigateur (Web Audio) pour mesurer les
 * silences réels de chaque verset : les MP3 portent de 0,1 à 0,7 s de silence en
 * tête et ~0,2 s en queue — la pause entendue après chaque verset, que seul le
 * rognage à l'échantillon près supprime.
 */
const EVERYAYAH_FOLDER: Record<ReciterId, string> = {
  'ar.husary': 'Husary_128kbps',
  'ar.alafasy': 'Alafasy_128kbps',
  'ar.minshawi': 'Minshawy_Murattal_128kbps',
  'ar.abdurrahmaansudais': 'Abdurrahmaan_As-Sudais_192kbps',
}

export function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

/** URL du même verset sur le miroir CORS — réservée à l'analyse, jamais à la lecture. */
export function analysisUrlFor(
  surahIndex: Array<{ surah: number; verseCount: number }>,
  reciter: string,
  globalAyah: number
): string | null {
  const folder = EVERYAYAH_FOLDER[reciter as ReciterId]
  const info = verseForGlobalAyah(surahIndex, globalAyah)
  if (!folder || !info) return null
  return `https://everyayah.com/data/${folder}/${pad3(info.surah)}${pad3(info.verse)}.mp3`
}

/**
 * Seuil de silence : -46 dBFS. Un seuil trop haut (-40 dB) coupe dans le fondu final
 * de la récitation — la fin allongée du verset vit entre -40 et -50 dB, et la trancher
 * s'entend comme une coupure brutale ; un fondu sous -46 dB est inaudible.
 */
export const SILENCE_THRESHOLD = 0.005

/**
 * Mesure les bornes sonores réelles d'un verset décodé : instant du premier et du
 * dernier échantillon au-dessus du seuil. Retourne { lead, tail } en secondes —
 * le silence de tête va de 0 à lead, la voix s'arrête à tail.
 */
export function scanSilenceBounds(
  samples: Float32Array,
  sampleRate: number,
  threshold = SILENCE_THRESHOLD
): { lead: number; tail: number; audible: number } {
  const stride = Math.max(1, Math.floor(sampleRate / 2000))
  let first = 0
  while (first < samples.length && Math.abs(samples[first]) < threshold) first += stride
  let last = samples.length - 1
  while (last > first && Math.abs(samples[last]) < threshold) last -= stride
  // fin AUDIBLE (-35 dB) : le fondu du verset vit 0,5-0,7 s entre -35 et -46 dB —
  // une zone déjà perçue comme du silence. La couture doit s'ancrer ici, pas au
  // plancher technique, sinon il reste une pause perçue d'une demi-seconde.
  let aud = last
  while (aud > first && Math.abs(samples[aud]) < AUDIBLE_THRESHOLD) aud -= stride
  return { lead: first / sampleRate, tail: last / sampleRate, audible: aud / sampleRate }
}

/** Seuil d'audibilité claire : -35 dBFS — en dessous, l'oreille entend du silence. */
export const AUDIBLE_THRESHOLD = 0.018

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
  return Array.from({ length: nextMeta.verseCount }, (_, i) => verseAudioUrl(reciter, base + i))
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
  return Array.from({ length: meta.verseCount }, (_, i) => verseAudioUrl(reciter, base + i))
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
      time: Math.max(0, Math.min(el?.currentTime ?? 0, 24 * 3600)),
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
// Second élément préchargé sur le verset suivant : à la fin du courant il démarre
// instantanément — les fichiers ne contiennent aucun silence, la pause perceptible
// venait de la réinitialisation du pipeline à chaque changement de src.
let nextEl: HTMLAudioElement | null = null
let nextElUrl: string | null = null
let continuation = false
let loop = false
let rate = 1
const listeners = new Set<Listener>()

/** Recuperateur et sourate a partir d'une url audio. */
function parseAudioUrl(url: string): { reciter: string; global: number } | null {
  const m = url.match(/audio\/(?:64|128|192)\/([^/]+)\/(\d+)\.mp3$/)
  return m ? { reciter: m[1], global: Number(m[2]) } : null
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
  const more = continuationUrls(indexData, last.reciter, last.global)
  if (!more) return false
  queue = [...queue, ...more]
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
  if (el) el.playbackRate = rate
  if (nextEl) nextEl.playbackRate = rate
}

/** Pré-charge les versets qui suivent dans la file pour une écoute sans à-coups. */
function prefetchAhead() {
  if (!queue) return
  for (const url of queue.slice(queueIndex + 1, queueIndex + 3)) cacheVerseOffline(url)
}

/** Index du verset qui suivra dans la file courante — boucle comprise,
 *  sans prolonger la file (la continuation se résout à la transition). */
function peekNextIndex(): number | null {
  if (!queue) return null
  if (queueIndex + 1 < queue.length) return queueIndex + 1
  return loop ? 0 : null
}

/**
 * Précharge le verset suivant dans le second élément : à la transition, démarrer
 * un élément déjà chargé ne prend que quelques millisecondes — la fluidité d'une
 * récitation continue, alors que changer la src du même élément réinitialisait
 * tout le pipeline de lecture (la pause entendue après chaque verset).
 */
function prepareNext() {
  if (typeof window === 'undefined') return
  const next = peekNextIndex()
  const url = queue && next !== null ? queue[next] : null
  if (!url) {
    if (nextEl) {
      nextEl.pause()
      nextEl.removeAttribute('src')
      nextEl.load()
    }
    nextElUrl = null
    return
  }
  if (nextElUrl === url && nextEl) return
  if (!nextEl) nextEl = wireElement()
  nextEl.preload = 'auto'
  nextEl.src = url
  nextEl.playbackRate = rate
  nextEl.load()
  nextElUrl = url
  // préchauffage : un play/pause silencieux initialise le pipeline du mobile
  // (décodeur, piste audio) pendant le chargement — la reprise au moment du
  // relais est alors une reprise à chaud, pas un démarrage froid de 200 ms.
  // Silencieux aussi en cas de refus d'autoplay : le chemin normal prime.
  const warm = nextEl
  warm.addEventListener('canplay', () => {
    if (nextEl !== warm || !warm.paused) return
    // muet pendant le prime : aucun fragment du verset suivant ne doit être
    // entendu pendant le verset courant — seul le pipeline est initialisé
    warm.volume = 0
    void warm.play().then(() => {
      if (nextEl !== warm) { warm.volume = 1; return }
      warm.pause()
      warm.currentTime = 0
      warm.volume = 1
    }).catch(() => { warm.volume = 1 })
  }, { once: true })
}

/** Transition de fin de verset : le second élément, déjà chargé, prend le relais
 *  sans recharge ; l'ancien devient l'emplacement de préchargement du suivant. */
function advanceWithPreloaded(nextUrl: string): boolean {
  if (!nextEl || nextElUrl !== nextUrl || nextEl.readyState < 2) return false
  const previous = el
  el = nextEl
  // l'ancien n'est PAS réutilisé comme emplacement de préchargement : il file
  // encore sa queue inaudible pendant que le relais démarre — le recouvrement.
  // Il s'éteint tout seul en fin de fichier (son ended est ignoré : a !== el).
  nextEl = null
  nextElUrl = null
  if (el) {
    el.loop = false
    el.playbackRate = rate
    // démarrage au premier son, pas au début du fichier : le silence de tête
    // est mesuré — sinon le relais recréerait la pause que la bascule vient d'éviter
    const trim = trimOf(nextUrl)
    if (trim && el.currentTime < trim.lead) el.currentTime = trim.lead
    const startPos = el.currentTime
    void el.play().catch(() => {})
    measurePlayLatency(el, startPos)
  }
  if (previous) previous.loop = false
  return true
}

function playCurrent() {
  const a = shared()
  if (!a || !currentUrl) return
  if (a.src !== currentUrl) a.src = currentUrl
  applyPendingTime(a)
  a.loop = loop && !queue
  applyRate()
  void a.play().catch(() => {})
  cacheVerseOffline(currentUrl)
  prefetchAhead()
  prepareNext()
  prefetchTrims()
  startHandoffTimer()
  persistSession()
  emit()
}

/* ---------- analyse des silences (runtime) ---------- */

type Trim = { lead: number; tail: number; audible: number; dur: number }
const trims = new Map<string, Trim>()
const trimPending = new Map<string, Promise<void>>()

let actx: AudioContext | null = null
function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!actx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    actx = new Ctor()
  }
  if (actx.state === 'suspended') void actx.resume().catch(() => {})
  return actx
}

/**
 * Mesure les silences d'un verset si ce n'est pas déjà fait — télécharge le fichier
 * depuis le miroir CORS, le décode, scanne les bornes. À l'arrivée, si le verset est
 * celui en cours de lecture et n'a pas encore atteint sa première borne, on saute le
 * silence de tête — la fluidité vaut aussi pour le tout premier verset.
 */
function ensureTrim(url: string): void {
  if (typeof window === 'undefined' || trims.has(url) || trimPending.has(url)) return
  const parsed = parseAudioUrl(url)
  const analysisUrl = parsed && analysisUrlFor(indexData, parsed.reciter, parsed.global)
  if (!analysisUrl) return
  const job = (async () => {
    try {
      const ctx = audioContext()
      if (!ctx) return
      const response = await fetch(analysisUrl)
      if (!response.ok) return
      const buffer = await response.arrayBuffer()
      const decoded = await ctx.decodeAudioData(buffer)
      const mono = decoded.getChannelData(0)
      const { lead, tail, audible } = scanSilenceBounds(mono, decoded.sampleRate)
      trims.set(url, { lead, tail, audible, dur: decoded.duration })
      // saut du silence de tête si le verset en cours n'a pas encore commencé de parler
      if (el && currentUrl === url && !el.paused && el.currentTime < lead - 0.05) {
        el.currentTime = lead
      }
    } catch {
      // hors-ligne, CORS ou decode impossible : la lecture garde ses silences, point
    } finally {
      trimPending.delete(url)
    }
  })()
  trimPending.set(url, job)
}

/** Le rognage connu d'un verset, ou null tant que l'analyse n'est pas arrivée. */
function trimOf(url: string | null): Trim | null {
  return url ? trims.get(url) ?? null : null
}

/** Prépare les mesures des versets à venir — la bascule anticipée en dépend. */
function prefetchTrims(): void {
  if (!queue) {
    if (currentUrl) ensureTrim(currentUrl)
    return
  }
  for (const url of queue.slice(queueIndex, queueIndex + 3)) ensureTrim(url)
}

/* ---------- bascule anticipée : la fin de silence n'attend pas l'événement ended ---------- */

const HANDOFF_INTERVAL_MS = 50
/** Respiration gardée après la fin AUDIBLE du verset — le rythme naturel d'une
 *  récitation continue. Le fondu résiduel (-35 à -46 dB) n'est pas coupé net :
 *  le verset sortant le file jusqu'au bout pendant que le suivant attaque,
 *  entièrement masqué par cette attaque — un fondu enchaîné, pas une coupure. */
const TAIL_MARGIN = 0.2
/**
 * Respiration visée entre la fin audible du verset et l'attaque du suivant — le
 * rythme d'une récitation continue naturelle. La bascule compense la latence de
 * démarrage MESURÉE de l'élément : elle est de ~30 ms sur desktop mais peut
 * atteindre 200-300 ms dans le pipeline audio mobile — non compensée, elle
 * recrée exactement la petite pause perçue sur téléphone.
 */
const BREATH = 0.08

/** Latence de démarrage mesurée du pipeline (seconde) — prior desktop, adaptée
 *  à chaque bascule par moyenne mobile : le mobile converge vers sa vraie valeur
 *  dès la première transition. */
let playLatency = 0.06

/** Mesure la latence réelle entre play() et le début effectif du rendu, puis
 *  l'intègre à la moyenne mobile — la compensation de la bascule suivante. */
function measurePlayLatency(el: HTMLAudioElement, startPos: number): void {
  if (typeof window === 'undefined') return
  const t0 = performance.now()
  let frames = 0
  const poll = () => {
    frames += 1
    if (el.currentTime > startPos + 0.015) {
      const sample = Math.min(0.6, Math.max(0.01, (performance.now() - t0) / 1000))
      playLatency = playLatency * 0.6 + sample * 0.4
      return
    }
    if (frames < 40 && !el.paused) requestAnimationFrame(poll)
  }
  requestAnimationFrame(poll)
}

/**
 * Fin de lecture effective d'un verset : la fin audible plus la respiration, jamais
 * au-delà de la durée de l'élément (le décalage d'encodage mp3 peut exagérer les bornes).
 */
export function effectiveEnd(elDuration: number, tail: number, margin = TAIL_MARGIN): number {
  return Math.min(elDuration, tail + margin)
}

let handoffTimer: ReturnType<typeof setInterval> | null = null

function startHandoffTimer(): void {
  if (handoffTimer || typeof window === 'undefined') return
  handoffTimer = setInterval(() => {
    if (!queue || !el || !currentUrl || el.paused || el.ended) return
    const trim = trimOf(currentUrl)
    if (!trim) return
    const duration = el.duration
    if (!duration || Number.isNaN(duration)) return
    const end = effectiveEnd(duration, trim.audible)
    const timeLeft = (end - el.currentTime) / rate
    // la bascule part d'autant plus tôt que le pipeline est lent à démarrer :
    // l'attaque du verset suivant vise la fin audible + la respiration, quel que
    // soit l'appareil — la latence est absorbée au lieu d'être entendue
    if (timeLeft <= BREATH + playLatency) advanceQueue()
  }, HANDOFF_INTERVAL_MS)
}

/**
 * Avance au verset suivant de la file — partagée entre la minuterie de bascule
 * anticipée (chemin normal) et l'événement ended (repli : trim inconnu, onglet
 * gelé, minuterie étranglée en arrière-plan).
 */
function advanceQueue(): void {
  if (!queue || !el) return
  let next = nextQueueIndex(queue.length, queueIndex, loop)
  if (next === null && extendQueue()) next = queueIndex + 1
  if (next === null) {
    queue = null
    emit()
    return
  }
  queueIndex = next
  currentUrl = queue[queueIndex]
  // relais instantané par l'élément préchargé — sinon repli sur la lecture simple
  if (!advanceWithPreloaded(currentUrl)) {
    playCurrent()
    return
  }
  cacheVerseOffline(currentUrl)
  prefetchAhead()
  prepareNext()
  prefetchTrims()
  persistSession()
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
  // fin de verset : la file avance toute seule — la lecture en chaîne est permise
  // car l'élément a déjà été débloqué par un geste de l'utilisateur
  a.addEventListener('ended', () => {
    if (a !== el) return
    if (!queue) return
    advanceQueue()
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
  const target = queueIndex + direction
  if (target < 0) {
    // lecture continue du Coran : le precedent en tout debut de file ouvre la fin
    // de la sourate precedente — la playlist est ouverte dans les deux sens
    if (continuation && currentUrl) {
      const parsed = parseAudioUrl(currentUrl)
      const urls = parsed && surahJumpUrls(indexData, parsed.reciter, parsed.global, -1)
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
  const urls = surahJumpUrls(indexData, parsed.reciter, parsed.global, direction)
  if (!urls) return false
  playQueue(urls, 0, true)
  return true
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
  if (a.src !== currentUrl) a.src = currentUrl
  applyPendingTime(a)
  applyRate()
  void a.play().catch(() => {})
  persistSession()
  emit()
}

/** Arrêt complet : la file est abandonnée et la piste oubliée — plus rien a reprendre. */
export function stopPlayback(): void {
  persistSession(true)
  queue = null
  currentUrl = null
  if (el) {
    el.pause()
    el.removeAttribute('src')
    el.load()
  }
  if (nextEl) {
    nextEl.pause()
    nextEl.removeAttribute('src')
    nextEl.load()
  }
  nextElUrl = null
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
