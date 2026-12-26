import { describe, expect, it } from 'vitest'
import { DEFAULT_RECITER, PLAYBACK_RATES, RECITERS, continuationUrls, globalAyahFromUrl, globalAyahNumber, nextQueueIndex, nextRate, surahJumpUrls, verseAudioUrl, verseForGlobalAyah } from './audio'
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
    // Sudais n'est pas publie en 128 kbps sur le CDN — son debit propre est applique
    expect(verseAudioUrl('ar.abdurrahmaansudais', 1)).toBe('https://cdn.islamic.network/quran/audio/192/ar.abdurrahmaansudais/1.mp3')
    // recitateur inconnu : repli sur 128, le debit le plus repandu
    expect(verseAudioUrl('ar.inconnu', 1)).toBe('https://cdn.islamic.network/quran/audio/128/ar.inconnu/1.mp3')
  })

  it('les récitateurs proposés sont des éditions distinctes', () => {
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

describe('lookup inverse du numero global', () => {
  it('retrouve la Fatiha et ses versets', () => {
    expect(verseForGlobalAyah(surahIndex, 1)).toEqual({ surah: 1, verse: 1 })
    expect(verseForGlobalAyah(surahIndex, 7)).toEqual({ surah: 1, verse: 7 })
  })

  it('retrouve le debut et la fin des sourates', () => {
    expect(verseForGlobalAyah(surahIndex, 8)).toEqual({ surah: 2, verse: 1 })
    expect(verseForGlobalAyah(surahIndex, 6222)).toEqual({ surah: 112, verse: 1 })
    expect(verseForGlobalAyah(surahIndex, 6236)).toEqual({ surah: 114, verse: 6 })
  })

  it('rejette les numeros hors limites', () => {
    expect(verseForGlobalAyah(surahIndex, 0)).toBeNull()
    expect(verseForGlobalAyah(surahIndex, 6237)).toBeNull()
    expect(verseForGlobalAyah(surahIndex, 1.5)).toBeNull()
  })

  it('est exactement inverse de globalAyahNumber sur toutes les sourates', () => {
    for (const meta of surahIndex) {
      for (const v of [1, meta.verseCount]) {
        const g = globalAyahNumber(surahIndex, meta.surah, v)!
        expect(verseForGlobalAyah(surahIndex, g)).toEqual({ surah: meta.surah, verse: v })
      }
    }
  })

  it('extrait le numero global d une url audio', () => {
    expect(globalAyahFromUrl('https://cdn.islamic.network/quran/audio/128/ar.husary/6222.mp3')).toBe(6222)
    expect(globalAyahFromUrl('https://example.com/x.mp3?y=1')).toBeNull()
    expect(globalAyahFromUrl('sans-chiffres')).toBeNull()
  })
})

describe('continuation inter-sourates (playlist)', () => {
  it('la fin de la Fatiha ouvre toute la sourate 2', () => {
    const urls = continuationUrls(surahIndex, 'ar.husary', 7)!
    expect(urls).not.toBeNull()
    expect(urls.length).toBe(286)
    expect(urls[0]).toBe(verseAudioUrl('ar.husary', 8))
    expect(urls[285]).toBe(verseAudioUrl('ar.husary', 293))
  })

  it('la fin de la sourate 113 ouvre la sourate 114', () => {
    const urls = continuationUrls(surahIndex, 'ar.husary', 6230)!
    expect(urls!.length).toBe(6)
    expect(urls![0]).toBe(verseAudioUrl('ar.husary', 6231))
    expect(urls![5]).toBe(verseAudioUrl('ar.husary', 6236))
  })

  it('rien apres la derniere sourate', () => {
    expect(continuationUrls(surahIndex, 'ar.husary', 6236)).toBeNull()
  })

  it('pas de continuation en milieu de sourate', () => {
    expect(continuationUrls(surahIndex, 'ar.husary', 5)).toBeNull()
    expect(continuationUrls(surahIndex, 'ar.husary', 100)).toBeNull()
  })
})
describe('saut direct de sourate (double-tap)', () => {
  it('depuis n importe quel verset de la Fatiha, le saut avant ouvre la sourate 2 au verset 1', () => {
    const urls = surahJumpUrls(surahIndex, 'ar.husary', 4, 1)!
    expect(urls.length).toBe(286)
    expect(urls[0]).toBe(verseAudioUrl('ar.husary', 8))
  })

  it('le saut arriere depuis la Baqara ouvre la Fatiha au verset 1', () => {
    const urls = surahJumpUrls(surahIndex, 'ar.husary', 100, -1)!
    expect(urls.length).toBe(7)
    expect(urls[0]).toBe(verseAudioUrl('ar.husary', 1))
  })

  it('rien avant la Fatiha ni apres la sourate 114', () => {
    expect(surahJumpUrls(surahIndex, 'ar.husary', 1, -1)).toBeNull()
    expect(surahJumpUrls(surahIndex, 'ar.husary', 6236, 1)).toBeNull()
  })

  it('le recitateur de la file est conserve', () => {
    const urls = surahJumpUrls(surahIndex, 'ar.alafasy', 4, 1)!
    expect(urls[0]).toBe(verseAudioUrl('ar.alafasy', 8))
  })
})

describe('rognage des silences — fluidité de la récitation', () => {
  it('l’url d’analyse pointe le miroir everyayah au format dossier/sssvvv', async () => {
    const { analysisUrlFor } = await import('./audio')
    expect(analysisUrlFor(surahIndex, 'ar.husary', 2)).toBe('https://everyayah.com/data/Husary_128kbps/001002.mp3')
    expect(analysisUrlFor(surahIndex, 'ar.minshawi', 8)).toBe('https://everyayah.com/data/Minshawy_Murattal_128kbps/002001.mp3')
    // récitateur inconnu ou verset hors limites : pas d'url d'analyse
    expect(analysisUrlFor(surahIndex, 'ar.inconnu', 2)).toBeNull()
    expect(analysisUrlFor(surahIndex, 'ar.husary', 9999)).toBeNull()
  })

  it('scanSilenceBounds trouve les bornes sonores d’un signal synthétique', async () => {
    const { scanSilenceBounds } = await import('./audio')
    const rate = 4000
    const samples = new Float32Array(rate * 4) // 4 s : silence | son | silence
    for (let i = rate; i < rate * 3; i++) samples[i] = 0.5 // son de la 1re à la 3e seconde
    const { lead, tail, audible } = scanSilenceBounds(samples, rate)
    expect(lead).toBeGreaterThan(0.9)
    expect(lead).toBeLessThan(1.1)
    expect(tail).toBeGreaterThan(2.9)
    expect(tail).toBeLessThan(3.1)
    // signal franc : fin audible = fin technique (pas de fondu)
    expect(audible).toBeGreaterThan(2.9)
    expect(audible).toBeLessThan(3.1)
  })

  it('scanSilenceBounds ignore le bruit sous le seuil', async () => {
    const { scanSilenceBounds, SILENCE_THRESHOLD } = await import('./audio')
    const rate = 4000
    const samples = new Float32Array(rate * 2).fill(SILENCE_THRESHOLD / 4) // souffle faible partout
    const { lead, tail } = scanSilenceBounds(samples, rate)
    // aucun son au-dessus du seuil : tout le fichier est traité comme silence
    expect(tail - lead).toBeLessThan(0.5)
  })

  it('effectiveEnd reste borné par la durée de l’élément', async () => {
    const { effectiveEnd } = await import('./audio')
    expect(effectiveEnd(10, 9.5)).toBeCloseTo(9.7, 2)
    // tail aberrant au-delà de la durée (décalage d’encodage) : jamais de coupure impossible
    expect(effectiveEnd(10, 10.4)).toBe(10)
  })
})
