import { describe, expect, it } from 'vitest'
import { hizbOfVerse, hizbsOfJuz, HIZBS } from './hizb'
import { isJuzDone, juzDoneCount, type ReadingState } from './reading-progress'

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
