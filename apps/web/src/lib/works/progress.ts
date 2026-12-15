// Progression de lecture des ouvrages (Jawahir aujourd'hui, tout texte structure demain) :
// position de reprise automatique et marque-pages manuels. Tout est local a l'appareil,
// pas de compte — memes conventions que la lecture du Coran et la memorisation.

export type WorkBookmark = {
  page: number
  ts: number
}

export type WorkReadingState = {
  /** derniere page ouverte (reprise) */
  position: number | null
  positionTs: number
  /** marque-pages poses par le lecteur */
  bookmarks: WorkBookmark[]
  /** pages effectivement ouvertes (avancement) */
  seen: number[]
}

const EMPTY: WorkReadingState = { position: null, positionTs: 0, bookmarks: [], seen: [] }

const stores = new Map<string, {
  state: WorkReadingState
  loaded: boolean
  listeners: Set<() => void>
}>()

function store(work: string) {
  let s = stores.get(work)
  if (!s) {
    s = { state: EMPTY, loaded: false, listeners: new Set() }
    stores.set(work, s)
  }
  return s
}

function key(work: string) {
  return `jamah-work-reading:${work}`
}

function load(work: string): WorkReadingState {
  const s = store(work)
  if (typeof window === 'undefined') return EMPTY
  if (s.loaded) return s.state
  s.loaded = true
  try {
    const raw = window.localStorage.getItem(key(work))
    if (!raw) return s.state
    const parsed = JSON.parse(raw) as Partial<WorkReadingState>
    s.state = {
      position: typeof parsed.position === 'number' ? parsed.position : null,
      positionTs: typeof parsed.positionTs === 'number' ? parsed.positionTs : 0,
      bookmarks: Array.isArray(parsed.bookmarks)
        ? parsed.bookmarks.filter((b) => b && Number.isInteger(b.page)).map((b) => ({ page: b.page, ts: b.ts || 0 }))
        : [],
      seen: Array.isArray(parsed.seen) ? parsed.seen.filter((n) => Number.isInteger(n)) : [],
    }
  } catch {
    // donnee corrompue : etat vierge sans casser la lecture
  }
  return s.state
}

function persist(work: string, next: WorkReadingState) {
  const s = store(work)
  s.state = next
  try {
    window.localStorage.setItem(key(work), JSON.stringify(next))
  } catch {
    // quota ou navigation privee : la progression reste en memoire pour la session
  }
  s.listeners.forEach((l) => l())
}

/** Instantane stable pour useSyncExternalStore. */
export function workReadingSnapshot(work: string): WorkReadingState {
  return load(work)
}
export function workReadingServerSnapshot(): WorkReadingState {
  return EMPTY
}
export function subscribeWorkReading(work: string, listener: () => void): () => void {
  const s = store(work)
  s.listeners.add(listener)
  return () => s.listeners.delete(listener)
}

/** Enregistre l'ouverture d'une page (position de reprise + avancement). */
export function markWorkPage(work: string, page: number) {
  const cur = load(work)
  if (cur.position === page && cur.seen.includes(page)) return
  persist(work, {
    ...cur,
    position: page,
    positionTs: Date.now(),
    seen: cur.seen.includes(page) ? cur.seen : [...cur.seen, page],
  })
}

/** Pose ou retire le marque-page d'une page. */
export function toggleWorkBookmark(work: string, page: number) {
  const cur = load(work)
  const has = cur.bookmarks.some((b) => b.page === page)
  persist(work, {
    ...cur,
    bookmarks: has
      ? cur.bookmarks.filter((b) => b.page !== page)
      : [...cur.bookmarks, { page, ts: Date.now() }].sort((a, b) => a.page - b.page),
  })
}
