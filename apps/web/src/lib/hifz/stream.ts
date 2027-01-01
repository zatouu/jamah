/**
 * Récitation continue : tous les versets d'une file sont assemblés dans UN flux,
 * lu par UN élément audio. Le relais entre deux éléments dépendait de l'appareil
 * (démarrage du lecteur, refus d'autoplay, minuteries) ; ici il n'y a plus de relais.
 */

import { frameCount, parseMp3, sliceFrames, voicedRange, type Mp3Frames } from './mp3'

const MIME = 'audio/mpeg'
/** -35 dBFS : en dessous, l'oreille entend du silence. */
const AUDIBLE = 0.018
/** Résonance gardée après la dernière voix audible. */
const TAIL_MARGIN = 0.07
/** Portions décodées pour trouver la voix — décoder un long verset entier sature un téléphone. */
const HEAD_SECONDS = 3
const TAIL_SECONDS = 5
const AHEAD_SECONDS = 45
const BEHIND_SECONDS = 20
const CACHE = 'jamah-audio-v2'
const MAX_OFFLINE = 300

type Clip = { bytes: Uint8Array<ArrayBuffer>; duration: number; lead: number }
type Segment = { index: number; start: number; end: number; lead: number }

export type StreamHost = {
  /** Url décodable (CORS) du verset d'indice donné, ou null. */
  sourceAt: (index: number) => string | null
  /** Indice qui suit dans la file, ou null en fin de lecture. */
  nextIndex: (index: number) => number | null
  onIndex: (index: number) => void
  /** Flux impossible à poursuivre : l'appelant reprend avec le lecteur simple. */
  onFail: (index: number, time: number) => void
}

function mediaSourceCtor(): typeof MediaSource | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { MediaSource?: typeof MediaSource; ManagedMediaSource?: typeof MediaSource }
  const Ctor = w.MediaSource ?? w.ManagedMediaSource
  return Ctor?.isTypeSupported(MIME) && 'OfflineAudioContext' in window ? Ctor : null
}

export function streamSupported(): boolean {
  return mediaSourceCtor() !== null
}

/** Premier et dernier instants audibles, tous canaux confondus. Null si tout est silencieux. */
export function audibleBounds(channels: Float32Array[], sampleRate: number, threshold = AUDIBLE): { start: number; end: number } | null {
  const loud = (i: number) => channels.some((c) => Math.abs(c[i]) >= threshold)
  const length = channels[0]?.length ?? 0
  let first = 0
  while (first < length && !loud(first)) first += 1
  if (first === length) return null
  let last = length - 1
  while (!loud(last)) last -= 1
  return { start: first / sampleRate, end: last / sampleRate }
}

async function boundsOf(mp3: Mp3Frames, from: number, to: number) {
  const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(sliceFrames(mp3, from, to).buffer)
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i))
  return audibleBounds(channels, decoded.sampleRate)
}

/**
 * Erreur de chargement classée : `permanent` quand réessayer est vain (fichier
 * absent, contenu indécodable — déterministe), transitoire sinon (réseau, 5xx).
 * La distinction est vitale : une micro-coupure réseau ne doit jamais condamner
 * un verset, alors qu'un 404 doit être écarté vite pour ne pas bloquer la sourate.
 */
class LoadError extends Error {
  constructor(message: string, readonly permanent: boolean) {
    super(message)
  }
}

async function fetchVerse(url: string, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const cache = 'caches' in window ? await caches.open(CACHE).catch(() => null) : null
  const hit = await cache?.match(url)
  if (hit) return new Uint8Array(await hit.arrayBuffer())
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new LoadError('réseau', false)
  }
  if (!response.ok) throw new LoadError(`audio ${response.status}`, response.status < 500)
  const copy = response.clone()
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (cache) {
    void cache.put(url, copy).then(async () => {
      const keys = await cache.keys()
      for (const key of keys.slice(0, Math.max(0, keys.length - MAX_OFFLINE))) await cache.delete(key)
    }).catch(() => {})
  }
  return bytes
}

async function loadClip(url: string, signal: AbortSignal): Promise<Clip> {
  const mp3 = parseMp3(await fetchVerse(url, signal))
  if (!mp3) throw new LoadError('mp3 illisible', true)
  const count = frameCount(mp3)
  const d = mp3.frameDuration
  const tailFrom = Math.max(0, count - Math.ceil(TAIL_SECONDS / d))
  const head = await boundsOf(mp3, 0, Math.min(count, Math.ceil(HEAD_SECONDS / d)))
  const tail = await boundsOf(mp3, tailFrom, count)
  const [from, to] = voicedRange(count, d, head?.start ?? 0, tail ? tailFrom * d + tail.end : count * d, TAIL_MARGIN)
  return { bytes: sliceFrames(mp3, from, to), duration: (to - from) * d, lead: from * d }
}

export class RecitationStream {
  private readonly source: MediaSource
  private readonly objectUrl: string
  private readonly abort = new AbortController()
  private buffer: SourceBuffer | null = null
  private segments: Segment[] = []
  private current: number
  private pumping = false
  private closed = false
  /** Versets introuvables après essais — ignorés pour ne jamais bloquer la lecture. */
  private readonly missing = new Set<number>()
  private loadingIndex: number | null = null
  private attempts = 0
  /** Incrémenté quand la suite de la file change : un chargement en cours devient caduc. */
  private revision = 0
  /** Une seule opération à la fois sur le tampon — contrainte de Media Source. */
  private lock: Promise<unknown> = Promise.resolve()

  constructor(private readonly el: HTMLAudioElement, private readonly host: StreamHost, startIndex: number, private readonly startTime = 0) {
    this.source = new (mediaSourceCtor()!)()
    this.current = startIndex
    this.objectUrl = URL.createObjectURL(this.source)
    // exigé par ManagedMediaSource (iPhone)
    el.disableRemotePlayback = true
    el.loop = false
    el.src = this.objectUrl
    this.source.addEventListener('sourceopen', this.open, { once: true })
    el.addEventListener('timeupdate', this.tick)
  }

  /** Position dans le fichier d'origine du verset en cours. */
  get verseTime(): number {
    const now = this.el.currentTime
    const s = this.segments.find((x) => x.start <= now && now < x.end)
    return s ? now - s.start + s.lead : this.startTime
  }

  /** La suite de la file a changé (boucle) : oublie ce qui est préparé après le verset en cours. */
  async refreshAhead(): Promise<void> {
    this.revision += 1
    const at = this.segments.findIndex((s) => this.el.currentTime < s.end)
    if (at < 0) return
    const end = this.segments[at].end
    this.segments = this.segments.slice(0, at + 1)
    try {
      await this.operate((b) => b.remove(end, Infinity))
      void this.pump()
    } catch {
      this.fail()
    }
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.abort.abort()
    this.el.removeEventListener('timeupdate', this.tick)
    URL.revokeObjectURL(this.objectUrl)
  }

  private readonly open = () => {
    if (this.closed) return
    try {
      this.buffer = this.source.addSourceBuffer(MIME)
      void this.pump()
    } catch {
      this.fail()
    }
  }

  private readonly tick = () => {
    const now = this.el.currentTime
    const s = this.segments.find((x) => x.start <= now && now < x.end)
    if (s && s.index !== this.current) {
      this.current = s.index
      this.host.onIndex(s.index)
    }
    void this.pump()
  }

  private fail(): void {
    if (this.closed) return
    const time = this.verseTime
    this.close()
    this.host.onFail(this.current, time)
  }

  private operate(run: (b: SourceBuffer) => void): Promise<void> {
    const job = this.lock.then(() => new Promise<void>((resolve, reject) => {
      const b = this.buffer
      if (!b || this.closed) return reject(new Error('flux fermé'))
      let failed = false
      const failure = () => { failed = true }
      const settle = () => {
        b.removeEventListener('updateend', settle)
        b.removeEventListener('error', failure)
        if (failed) reject(new Error('tampon audio'))
        else resolve()
      }
      b.addEventListener('updateend', settle)
      b.addEventListener('error', failure)
      try {
        run(b)
      } catch {
        failed = true
      }
      if (!b.updating) settle()
    }))
    this.lock = job.catch(() => {})
    return job
  }

  private async pump(): Promise<void> {
    if (this.pumping || this.closed || !this.buffer) return
    this.pumping = true
    try {
      while (!this.closed) {
        const last = this.segments.at(-1)
        const end = last?.end ?? 0
        if (last && end - this.el.currentTime > AHEAD_SECONDS) break
        const revision = this.revision
        let index = last ? this.host.nextIndex(last.index) : this.current
        while (index !== null && this.missing.has(index)) index = this.host.nextIndex(index)
        if (index !== null && index !== this.loadingIndex) {
          this.loadingIndex = index
          this.attempts = 0
        }
        if (index === null) {
          await this.lock
          if (revision !== this.revision) continue
          if (this.source.readyState === 'open') this.source.endOfStream()
          break
        }
        const url = this.host.sourceAt(index)
        if (!url) throw new Error('source absente')
        const clip = await loadClip(url, this.abort.signal)
        const before = this.el.currentTime - BEHIND_SECONDS
        if (before > BEHIND_SECONDS) {
          await this.operate((b) => b.remove(0, before))
          this.segments = this.segments.filter((s) => s.end > before)
        }
        if (revision !== this.revision) continue
        await this.operate((b) => {
          b.timestampOffset = end
          b.appendBuffer(clip.bytes)
        })
        if (revision !== this.revision) continue
        // la fin réelle du tampon fait foi : un écart d'une trame créerait un trou
        const { buffered } = this.buffer
        const actual = buffered.length ? buffered.end(buffered.length - 1) : 0
        this.segments.push({ index, start: end, end: actual > end ? actual : end + clip.duration, lead: clip.lead })
        if (!last && this.startTime > clip.lead) {
          this.el.currentTime = Math.min(this.startTime - clip.lead, Math.max(0, clip.duration - 0.1))
        }
      }
    } catch (err) {
      // un verset à venir manque : on joue ce qui est prêt et on réessaie —
      // mais l'échec n'est pas traité pareil selon sa nature (incident du 31/12 :
      // deux micro-coupures rapprochées condamnaient un verset existant, en silence) —
      // un fichier absent (404) ou indécodable est écarté vite, une erreur réseau
      // est réessayée avec backoff — plusieurs minutes avant l'abandon
      this.attempts += 1
      const permanent = !(err instanceof LoadError) || err.permanent
      const epuise = permanent ? this.attempts >= 2 : this.attempts >= 10
      if (this.loadingIndex !== null && epuise) {
        this.missing.add(this.loadingIndex)
        this.attempts = 0
      } else if (this.loadingIndex !== null && !this.closed) {
        // backoff exponentiel plafonné — et surtout un minuteur : en fin de tampon
        // timeupdate ne tire plus, le prochain tick ne viendrait jamais
        const delai = permanent ? 800 : Math.min(2000 * 2 ** (this.attempts - 1), 20000)
        window.setTimeout(() => void this.pump(), delai)
      }
      const end = this.segments.at(-1)?.end ?? 0
      if (end - this.el.currentTime < 1 && this.loadingIndex === null) this.fail()
    } finally {
      this.pumping = false
    }
  }
}
