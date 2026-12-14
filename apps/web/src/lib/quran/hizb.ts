import hizbData from '@/content/quran/hizb.json'

export type HizbInfo = {
  hizb: number
  juz: number
  half: 1 | 2
  startSurah: number
  startVerse: number
  endSurah: number
  endVerse: number
  verseCount: number
}

export const HIZBS = hizbData as HizbInfo[]

const cmp = (s1: number, v1: number, s2: number, v2: number) => s1 - s2 || v1 - v2

const cache = new Map<string, number | null>()

/** Hizb (1-60) contenant le verset, d'apres les bornes du mushaf — le verset
 *  de debut d'un hizb est celui ou tombe la marque ۞ de fin de quart. */
export function hizbOfVerse(surah: number, verse: number): number | null {
  const key = `${surah}:${verse}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  let found: number | null = null
  for (const h of HIZBS) {
    if (cmp(surah, verse, h.startSurah, h.startVerse) >= 0 && cmp(surah, verse, h.endSurah, h.endVerse) <= 0) {
      found = h.hizb
      break
    }
  }
  cache.set(key, found)
  return found
}

/** Les deux hizbs d'un juz, dans l'ordre — invariant structurel valide a la generation. */
export function hizbsOfJuz(juz: number): [HizbInfo, HizbInfo] {
  const hs = HIZBS.filter((h) => h.juz === juz)
  return [hs[0], hs[1]]
}
