import { describe, expect, it } from 'vitest'
import { DEFAULT_RECITER, RECITERS, globalAyahNumber, verseAudioUrl } from './audio'
import surahIndex from '@/content/quran/index.json'

describe('numérotation globale des versets', () => {
  it('la Fatiha commence à 1', () => {
    expect(globalAyahNumber(surahIndex, 1, 1)).toBe(1)
    expect(globalAyahNumber(surahIndex, 1, 7)).toBe(7)
  })

  it('la vache commence après les 7 versets de la Fatiha', () => {
    expect(globalAyahNumber(surahIndex, 2, 1)).toBe(8)
  })

  it('la dernière sourate atteint exactement 6236', () => {
    expect(globalAyahNumber(surahIndex, 114, 6)).toBe(6236)
  })

  it('rejette les versets hors limites', () => {
    expect(globalAyahNumber(surahIndex, 1, 8)).toBeNull()
    expect(globalAyahNumber(surahIndex, 115, 1)).toBeNull()
    expect(globalAyahNumber(surahIndex, 2, 0)).toBeNull()
  })

  it('chaque sourate démarre là où la précédente s’est arrêtée', () => {
    for (const meta of surahIndex) {
      if (meta.surah === 1) continue
      const last = globalAyahNumber(surahIndex, meta.surah - 1, surahIndex[meta.surah - 2].verseCount)!
      expect(globalAyahNumber(surahIndex, meta.surah, 1)).toBe(last + 1)
    }
  })
})

describe('URL audio', () => {
  it('pointe le CDN islamic.network au format bitrade/édition/verset', () => {
    expect(verseAudioUrl('ar.husary', 1)).toBe('https://cdn.islamic.network/quran/audio/128/ar.husary/1.mp3')
  })

  it('les trois récitateurs proposés sont des éditions distinctes', () => {
    const urls = RECITERS.map((r) => verseAudioUrl(r.id, 1))
    expect(new Set(urls).size).toBe(RECITERS.length)
    expect(RECITERS.some((r) => r.id === DEFAULT_RECITER)).toBe(true)
  })
})
