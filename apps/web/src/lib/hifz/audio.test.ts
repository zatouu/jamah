import { describe, expect, it } from 'vitest'
import { DEFAULT_RECITER, PLAYBACK_RATES, RECITERS, globalAyahNumber, nextQueueIndex, nextRate, verseAudioUrl } from './audio'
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

describe('file d’écoute continue', () => {
  it('avance au verset suivant dans la file', () => {
    expect(nextQueueIndex(7, 0, false)).toBe(1)
    expect(nextQueueIndex(7, 5, false)).toBe(6)
  })

  it('s’arrête en fin de file sans boucle', () => {
    expect(nextQueueIndex(7, 6, false)).toBeNull()
    expect(nextQueueIndex(1, 0, false)).toBeNull()
  })

  it('repart au début en fin de file avec boucle', () => {
    expect(nextQueueIndex(7, 6, true)).toBe(0)
    expect(nextQueueIndex(1, 0, true)).toBe(0)
  })

  it('ne boucle jamais une file vide', () => {
    expect(nextQueueIndex(0, 0, true)).toBeNull()
  })
})

describe('vitesse de lecture', () => {
  it('cycle dans l’ordre des vitesses proposées', () => {
    expect(nextRate(1)).toBe(1.25)
    expect(nextRate(1.25)).toBe(1.5)
    expect(nextRate(1.5)).toBe(0.75)
    expect(nextRate(0.75)).toBe(1)
  })

  it('retombe au début du cycle pour une valeur inconnue', () => {
    expect(nextRate(2)).toBe(PLAYBACK_RATES[0])
  })

  it('la vitesse normale est proposée', () => {
    expect(PLAYBACK_RATES).toContain(1)
  })
})
