import { describe, expect, it } from 'vitest'
import { hizbOfVerse, hizbsOfJuz, HIZBS } from './hizb'
import { bookmarkInPassage, isJuzDone, juzDoneCount, type Bookmark, type ReadingState } from './reading-progress'

describe('donnees hizb', () => {
  it('couvre exactement 60 hizbs, 2 par juz dans l ordre', () => {
    expect(HIZBS).toHaveLength(60)
    for (let j = 1; j <= 30; j++) {
      const [a, b] = hizbsOfJuz(j)
      expect(a.hizb).toBe(2 * j - 1)
      expect(b.hizb).toBe(2 * j)
    }
  })

  it('place les bornes classiques du mushaf', () => {
    expect(hizbOfVerse(1, 1)).toBe(1)
    expect(hizbOfVerse(2, 74)).toBe(1)
    expect(hizbOfVerse(2, 75)).toBe(2)
    expect(hizbOfVerse(114, 6)).toBe(60)
    expect(hizbOfVerse(78, 1)).toBe(59)
  })

  it('chaque borne de hizb appartient bien a son hizb', () => {
    for (const h of HIZBS) {
      expect(hizbOfVerse(h.startSurah, h.startVerse)).toBe(h.hizb)
      expect(hizbOfVerse(h.endSurah, h.endVerse)).toBe(h.hizb)
    }
  })
})

describe('reprise automatique — verset visible', () => {
  const bookmark: Bookmark = { kind: 'surah', id: 2, surah: 2, verse: 74, ts: 1 }

  it('retrouve le verset dans une sourate simple', () => {
    expect(bookmarkInPassage(bookmark, [{ n: 73 }, { n: 74 }, { n: 75 }], 2)).toEqual(bookmark)
  })

  it('refuse un verset absent ou une autre sourate', () => {
    expect(bookmarkInPassage(bookmark, [{ n: 73 }, { n: 75 }], 2)).toBeNull()
    expect(bookmarkInPassage(bookmark, [{ n: 74 }], 3)).toBeNull()
    expect(bookmarkInPassage(null, [{ n: 74 }], 2)).toBeNull()
  })

  it('retrouve le verset dans une lecture multi-sourates', () => {
    expect(bookmarkInPassage(bookmark, [{ n: 286, surah: 2 }, { n: 74, surah: 2 }, { n: 1, surah: 3 }], 3)).toEqual(bookmark)
    expect(bookmarkInPassage(bookmark, [{ n: 74, surah: 3 }], 3)).toBeNull()
  })
})

describe('progression de lecture — predicats', () => {
  const state = (hizbDone: number[]): ReadingState => ({ bookmark: null, hizbDone })

  it('un juz n est lu que quand ses deux hizbs le sont', () => {
    expect(isJuzDone(state([]), 1)).toBe(false)
    expect(isJuzDone(state([1]), 1)).toBe(false)
    expect(isJuzDone(state([2]), 1)).toBe(false)
    expect(isJuzDone(state([1, 2]), 1)).toBe(true)
    expect(isJuzDone(state([1, 2]), 2)).toBe(false)
    expect(isJuzDone(state([1, 2, 3, 4]), 2)).toBe(true)
  })

  it('compte les ajza termines', () => {
    expect(juzDoneCount(state([]))).toBe(0)
    expect(juzDoneCount(state([1, 2, 3]))).toBe(1)
    expect(juzDoneCount(state([1, 2, 3, 4, 59, 60]))).toBe(3)
  })
})
