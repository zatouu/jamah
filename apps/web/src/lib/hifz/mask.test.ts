import { describe, expect, it } from 'vitest'
import { WAQF_TOKEN, maskIndices, tokenizeVerse } from './mask'

describe('découpage du verset pour le masquage', () => {
  it('les signes de pause ne sont pas des mots', () => {
    // 2:37 — douze tokens dont le signe de pause ۚ, onze vrais mots
    const { tokens, wordPosition, wordCount } = tokenizeVerse(
      'فَتَلَقَّىٰٓ ءَادَمُ مِن رَّبِّهِۦ كَلِمَٰتٍۢ فَتَابَ عَلَيْهِ ۚ إِنَّهُۥ هُوَ ٱلتَّوَّابُ ٱلرَّحِيمُ'
    )
    expect(tokens.length).toBe(12)
    expect(wordCount).toBe(11)
    expect(wordPosition[7]).toBe(-1) // ۚ hors alignement
    expect(wordPosition[8]).toBe(7) // إِنَّهُۥ reprend la numérotation des mots
    expect(wordPosition.filter((p) => p >= 0).length).toBe(11)
  })

  it('un verset sans signe de pause : numérotation directe', () => {
    const { wordCount, wordPosition } = tokenizeVerse('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')
    expect(wordCount).toBe(4)
    expect(wordPosition).toEqual([0, 1, 2, 3])
  })

  it('le signe de prosternation ۩ est exclu', () => {
    expect(WAQF_TOKEN.test('۩')).toBe(true)
    expect(WAQF_TOKEN.test('بِسْمِ')).toBe(false)
  })
})

describe('sélection des mots masqués', () => {
  it('déterministe pour un même verset', () => {
    expect([...maskIndices(11, 0.6, 'quran:2:37')]).toEqual([...maskIndices(11, 0.6, 'quran:2:37')])
  })

  it('croissante avec le ratio : masqué à 35 % l’est encore à 80 %', () => {
    const seed = 'quran:1:1'
    for (const n of [4, 9, 11]) {
      const early = maskIndices(n, 0.35, seed)
      const late = maskIndices(n, 0.8, seed)
      for (const i of early) expect(late.has(i)).toBe(true)
    }
  })

  it('proportionnelle au nombre de mots, bornée', () => {
    expect(maskIndices(10, 0, 'x').size).toBe(0)
    expect(maskIndices(10, 1, 'x').size).toBe(10)
    expect(maskIndices(10, 0.6, 'x').size).toBe(6)
  })
})

describe('invariant d’alignement avec la translittération mot à mot', () => {
  it('sur tout le Coran : trw présent ⇔ exactement autant de mots que l’arabe', async () => {
    let aligned = 0
    let missing = 0
    for (let chapter = 1; chapter <= 114; chapter++) {
      const surah = (await import(`@/content/quran/surah-${chapter}.json`)).default
      for (const verse of surah.verses) {
        const { wordCount } = tokenizeVerse(verse.ar)
        if (verse.trw) {
          expect(verse.trw.length).toBe(wordCount)
          aligned++
        } else {
          missing++
        }
      }
    }
    // 6235 versets alignés ; seul 37:130 diverge éditorialement (repli proportionnel)
    expect(aligned).toBeGreaterThan(6200)
    expect(missing).toBeLessThanOrEqual(1)
  })
})
