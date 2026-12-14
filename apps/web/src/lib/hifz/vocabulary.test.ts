import { describe, expect, it } from 'vitest'
import { VOCAB_DECK, VOCAB_COVERAGE, anchorInVerse, bareForm, chooseAnchor, glossFor, nextNewWords, wordTokens } from './vocabulary'
import { VOCAB_GLOSSARY } from '@/content/vocabulary-glossary'

describe('invariants du deck de vocabulaire', () => {
  it('chaque mot du deck a sa glose française et anglaise', () => {
    for (const w of VOCAB_DECK) {
      const g = VOCAB_GLOSSARY[w.bare]
      expect(g, `glose manquante pour ${w.bare} (rang ${w.rank})`).toBeTruthy()
      expect(g.fr.length, `glose fr vide pour ${w.bare}`).toBeGreaterThan(0)
      expect(g.en.length, `glose en vide pour ${w.bare}`).toBeGreaterThan(0)
    }
  })

  it('la normalisation bareForm est synchrone du script d’extraction sur tout le deck', () => {
    // la forme de citation, normalisée, doit retomber sur la clé bare —
    // toute divergence entre le script et le module casserait ce test
    for (const w of VOCAB_DECK) {
      expect(bareForm(w.citation), `${w.citation} ≠ ${w.bare}`).toBe(w.bare)
    }
  })

  it('le deck est strictement trié par fréquence décroissante', () => {
    for (let i = 1; i < VOCAB_DECK.length; i++) {
      expect(VOCAB_DECK[i].count).toBeLessThanOrEqual(VOCAB_DECK[i - 1].count)
    }
  })

  it('les rangs sont consécutifs de 1 à N', () => {
    VOCAB_DECK.forEach((w, i) => expect(w.rank).toBe(i + 1))
  })

  it('la couverture affichée est cohérente avec les données', () => {
    expect(VOCAB_COVERAGE).toBeGreaterThan(45)
    expect(VOCAB_COVERAGE).toBeLessThan(60)
  })

  it('la première occurrence pointe un verset valide du Coran', () => {
    for (const w of VOCAB_DECK) {
      expect(w.first.s).toBeGreaterThanOrEqual(1)
      expect(w.first.s).toBeLessThanOrEqual(114)
      expect(w.first.pos).toBeGreaterThanOrEqual(1)
    }
  })
})

describe('normalisation et segmentation des mots', () => {
  it('les désinences casuelles fusionnent', () => {
    expect(bareForm('ٱللَّهُ')).toBe(bareForm('ٱللَّهِ'))
    expect(bareForm('ٱللَّهُ')).toBe('الله')
  })

  it('les signes coraniques attachés sont ignorés', () => {
    expect(bareForm('مِنۢ')).toBe(bareForm('مِن'))
  })

  it('les signes de pause ne sont pas des mots', () => {
    const tokens = wordTokens('قُلْ هُوَ ٱللَّهُ أَحَدٌ')
    expect(tokens).toEqual(['قُلْ', 'هُوَ', 'ٱللَّهُ', 'أَحَدٌ'])
  })
})

describe('ancrage dans les versets connus', () => {
  const fatiha1 = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'
  const ikhlas1 = 'قُلْ هُوَ ٱللَّهُ أَحَدٌ'

  it('trouve la position du mot dans le verset', () => {
    expect(anchorInVerse(fatiha1, 'الله')).toBe(2)
    expect(anchorInVerse(ikhlas1, 'الله')).toBe(3)
    expect(anchorInVerse(ikhlas1, 'قل')).toBe(1)
  })

  it('null quand le mot est absent', () => {
    expect(anchorInVerse(ikhlas1, 'من')).toBeNull()
  })

  it('l’ancre préfère un verset connu à la première occurrence', () => {
    const allah = VOCAB_DECK.find((w) => w.bare === 'الله')!
    const anchor = chooseAnchor(allah, [{ s: 112, v: 1, ar: ikhlas1 }])
    expect(anchor).toEqual({ s: 112, v: 1, pos: 3 })
  })

  it('l’ancre retombe sur la première occurrence sans verset connu', () => {
    const allah = VOCAB_DECK.find((w) => w.bare === 'الله')!
    expect(chooseAnchor(allah, [])).toEqual(allah.first)
  })
})

describe('introduction des mots nouveaux', () => {
  it('les premiers mots suivent l’ordre de fréquence', () => {
    const next = nextNewWords(new Set(), [], 3)
    expect(next.map((w) => w.rank)).toEqual([1, 2, 3])
  })

  it('les mots déjà en rotation sont passés', () => {
    const next = nextNewWords(new Set(['من', 'الله']), [], 2)
    expect(next.map((w) => w.bare)).toEqual(['فى', 'ما'])
  })

  it('un mot fréquent plus tardif mais présent dans les versets connus passe devant', () => {
    const qul = VOCAB_DECK.find((w) => w.bare === 'قل')!
    expect(qul.rank).toBeGreaterThan(4)
    // verset artificiel ne contenant que le mot cible — aucun autre mot du deck n'est ancré
    const known = [{ s: 112, v: 1, ar: 'قُلْ' }]
    const next = nextNewWords(new Set(), known, 5)
    expect(next[0].bare).toBe('قل')
    expect(next.slice(1).map((w) => w.rank)).toEqual([1, 2, 3, 4])
  })
})

describe('gloses', () => {
  it('le français et l’anglais sont servis selon la langue', () => {
    expect(glossFor('الله', 'fr')).toBe('Allah')
    expect(glossFor('من', 'fr')).toContain('de')
    expect(glossFor('من', 'en')).toContain('from')
  })
})
