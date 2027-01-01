import { describe, expect, it } from 'vitest'
import { DEFAULT_RECITER, PLAYBACK_RATES, RECITERS, continuationUrls, globalAyahFromUrl, globalAyahNumber, nextQueueIndex, nextRate, queueForMode, queueModeOf, streamUrlFor, surahJumpUrls, verseAudioUrl, verseForGlobalAyah } from './audio'
import { frameCount, parseMp3, sliceFrames, voicedRange } from './mp3'
import { audibleBounds } from './stream'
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
  it('la fin de la Fatiha ouvre toute la sourate 2, precedee de la basmala', () => {
    const urls = continuationUrls(surahIndex, 'ar.husary', 7)!
    expect(urls).not.toBeNull()
    expect(urls.length).toBe(287)
    expect(urls[0]).toBe('/audio-fr/basmala-ar.husary.mp3')
    expect(urls[1]).toBe(verseAudioUrl('ar.husary', 8))
    expect(urls[286]).toBe(verseAudioUrl('ar.husary', 293))
  })

  it('la fin de la sourate 113 ouvre la sourate 114', () => {
    const urls = continuationUrls(surahIndex, 'ar.husary', 6230)!
    expect(urls!.length).toBe(7)
    expect(urls![0]).toBe('/audio-fr/basmala-ar.husary.mp3')
    expect(urls![1]).toBe(verseAudioUrl('ar.husary', 6231))
    expect(urls![6]).toBe(verseAudioUrl('ar.husary', 6236))
  })

  it('le repentir n a pas de basmala inseree', () => {
    // sourate 9 : pas de basmala — le dernier verset de la sourate 8 est le global 1235
    const urls = continuationUrls(surahIndex, 'ar.husary', 1235)!
    expect(urls.every((u) => !u.includes('basmala'))).toBe(true)
    expect(urls[0]).toBe(verseAudioUrl('ar.husary', 1236))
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
    expect(urls.length).toBe(287)
    expect(urls[0]).toBe('/audio-fr/basmala-ar.husary.mp3')
    expect(urls[1]).toBe(verseAudioUrl('ar.husary', 8))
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

  it('le recitateur de la file est conserve, basmala comprise', () => {
    const urls = surahJumpUrls(surahIndex, 'ar.alafasy', 4, 1)!
    expect(urls[0]).toBe('/audio-fr/basmala-ar.alafasy.mp3')
    expect(urls[1]).toBe(verseAudioUrl('ar.alafasy', 8))
  })
})

describe('assemblage des versets en flux continu', () => {
  it('le miroir CORS est adressé au format dossier/sssvvv', () => {
    expect(streamUrlFor(surahIndex, 'ar.husary', 2)).toBe('https://everyayah.com/data/Husary_128kbps/001002.mp3')
    expect(streamUrlFor(surahIndex, 'ar.minshawi', 8)).toBe('https://everyayah.com/data/Minshawy_Murattal_128kbps/002001.mp3')
    expect(streamUrlFor(surahIndex, 'ar.inconnu', 2)).toBeNull()
    expect(streamUrlFor(surahIndex, 'ar.husary', 9999)).toBeNull()
  })

  // trame MPEG-1 Layer III, 128 kbps, 44,1 kHz : 417 octets
  const frame = (fill = 0) => {
    const f = new Uint8Array(417).fill(fill)
    f.set([0xff, 0xfb, 0x90, 0x00])
    return f
  }
  const join = (...parts: Uint8Array[]) => new Uint8Array(parts.flatMap((p) => [...p]))

  it('écarte l’étiquette ID3, la trame d’information et les octets finaux', () => {
    const id3 = new Uint8Array(30)
    id3.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 20])
    const info = frame()
    info.set([0x49, 0x6e, 0x66, 0x6f], 36)
    const mp3 = parseMp3(join(id3, info, frame(1), frame(2), new Uint8Array(50)))!
    expect(frameCount(mp3)).toBe(2)
    expect(sliceFrames(mp3, 1, 2)).toEqual(frame(2))
  })

  it('refuse un contenu qui n’est pas du MP3', () => {
    expect(parseMp3(new Uint8Array(2000))).toBeNull()
  })

  it('garde l’amorce et la résonance, sans sortir du fichier', () => {
    expect(voicedRange(100, 0.5, 5, 20, 1)).toEqual([8, 42])
    expect(voicedRange(10, 0.5, 0, 5, 1)).toEqual([0, 10])
  })

  it('trouve la voix sur tous les canaux', () => {
    const left = new Float32Array(1000)
    const right = new Float32Array(1000)
    left[600] = 0.5
    right[200] = -0.5
    expect(audibleBounds([left, right], 1000)).toEqual({ start: 0.2, end: 0.6 })
    expect(audibleBounds([new Float32Array(10)], 1000)).toBeNull()
  })
})

describe('modes d’écoute français', () => {
  const ar = (g: number) => verseAudioUrl('ar.husary', g)

  it('le mode arabe ne change rien', () => {
    const urls = [ar(1), ar(2), ar(3)]
    expect(queueForMode(urls, 'ar')).toEqual(urls)
  })

  it('le mode français remplace chaque verset par son fichier du site', () => {
    expect(queueForMode([ar(1), ar(8)], 'fr')).toEqual(['/audio-fr/1.mp3', '/audio-fr/8.mp3'])
  })

  it('le mode alterné fait suivre chaque verset arabe de sa traduction', () => {
    expect(queueForMode([ar(1), ar(2)], 'arfr')).toEqual([ar(1), '/audio-fr/1.mp3', ar(2), '/audio-fr/2.mp3'])
  })

  it('le numéro global se retrouve dans les deux formats d’url', () => {
    expect(globalAyahFromUrl(ar(6226))).toBe(6226)
    expect(globalAyahFromUrl('/audio-fr/6226.mp3')).toBe(6226)
  })

  it('le mode d’une file se lit dans son contenu — reprise de session comprise', () => {
    expect(queueModeOf([ar(1), ar(2)])).toBe('ar')
    expect(queueModeOf(['/audio-fr/1.mp3', '/audio-fr/2.mp3'])).toBe('fr')
    expect(queueModeOf([ar(1), '/audio-fr/1.mp3', ar(2), '/audio-fr/2.mp3'])).toBe('arfr')
  })

  it('les entrées méconnues sont conservées', () => {
    expect(queueForMode(['https://exemple.fr/x.mp3'], 'fr')).toEqual(['https://exemple.fr/x.mp3'])
  })
})
