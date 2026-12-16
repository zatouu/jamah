// Progression de lecture du Coran (distincte de la memorisation) : marque-page
// automatique « ou je me suis arrete » et hizbs marques comme lus — la khatma
// du Ramadan se suit juz par juz, chaque juz etant deux hizbs. Tout est local
// a l'appareil, pas de compte : memes conventions que les preferences audio.

export type Bookmark = {
  kind: 'surah' | 'juz'
  id: number
  surah: number
  verse: number
  ts: number
}

export type ReadingState = {
  bookmark: Bookmark | null
  hizbDone: number[]
}

const KEY = 'jamah-quran-reading'
const EMPTY: ReadingState = { bookmark: null, hizbDone: [] }

let state: ReadingState = EMPTY
let loaded = false
const listeners = new Set<() => void>()

function load(): ReadingState {
  if (typeof window === 'undefined') return EMPTY
  if (loaded) return state
  loaded = true
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return state
    const parsed = JSON.parse(raw) as Partial<ReadingState>
    state = {
      bookmark: parsed.bookmark && typeof parsed.bookmark.verse === 'number' ? (parsed.bookmark as Bookmark) : null,
      hizbDone: Array.isArray(parsed.hizbDone) ? parsed.hizbDone.filter((n) => Number.isInteger(n) && n >= 1 && n <= 60) : [],
    }
  } catch {
    // donnee corrompue : on repart d'un etat vierge sans casser la lecture
  }
  return state
}

function persist(next: ReadingState) {
  state = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // quota ou navigation privee : la progression reste en memoire pour la session
  }
  listeners.forEach((l) => l())
}

/** Instantane stable pour useSyncExternalStore — meme reference tant que rien ne change. */
export function readingSnapshot(): ReadingState {
  return load()
}
export function readingServerSnapshot(): ReadingState {
  return EMPTY
}
export function subscribeReading(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function saveBookmark(bookmark: Omit<Bookmark, 'ts'>) {
  persist({ ...load(), bookmark: { ...bookmark, ts: Date.now() } })
}

/** Vrai quand le marque-page désigne un verset effectivement présent dans le passage affiché. */
export function bookmarkInPassage(
  bookmark: Bookmark | null | undefined,
  verses: { n: number; surah?: number }[],
  fallbackSurah: number,
): Bookmark | null {
  if (!bookmark) return null
  return verses.some((v) => (v.surah ?? fallbackSurah) === bookmark.surah && v.n === bookmark.verse) ? bookmark : null
}

export function isHizbDone(s: ReadingState, hizb: number): boolean {
  return s.hizbDone.includes(hizb)
}

export function toggleHizb(hizb: number) {
  const s = load()
  const done = s.hizbDone.includes(hizb)
  persist({
    ...s,
    hizbDone: done ? s.hizbDone.filter((h) => h !== hizb) : [...s.hizbDone, hizb].sort((a, b) => a - b),
  })
}

/** Un juz est lu quand ses deux hizbs le sont. */
export function isJuzDone(s: ReadingState, juz: number): boolean {
  const h1 = 2 * juz - 1
  return s.hizbDone.includes(h1) && s.hizbDone.includes(h1 + 1)
}

export function juzDoneCount(s: ReadingState): number {
  let count = 0
  for (let j = 1; j <= 30; j++) if (isJuzDone(s, j)) count++
  return count
}
