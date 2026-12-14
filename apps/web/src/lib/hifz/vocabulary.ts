/**
 * Vocabulaire coranique — données et logique pure.
 * Le deck est la liste de fréquence (top de vocabulary.json) ; les mots entrent en
 * rotation dans cet ordre, sauf ceux déjà rencontrés dans les versets mémorisés,
 * qui passent devant — la synergie avec la mémorisation. Chaque carte s'ancre de
 * préférence dans un verset que l'utilisateur connaît, sinon dans la première
 * occurrence du Coran.
 */

import vocabData from '@/content/quran/vocabulary.json'
import { VOCAB_GLOSSARY } from '@/content/vocabulary-glossary'

export type VocabWord = {
  bare: string
  citation: string
  rank: number
  count: number
  first: { s: number; v: number; pos: number }
}

/** Le deck de référence — ordre de fréquence, immuable. */
export const VOCAB_DECK: VocabWord[] = vocabData.words as VocabWord[]

/** Couverture du texte coranique par le deck (pourcentage, ex. 51.5). */
export const VOCAB_COVERAGE: number = vocabData.coverage

// voyelles, tanwin et signes divers, alif suscrit, tatweel, signes coraniques d'annotation.
// Doit rester strictement identique à scripts/build-vocabulary.mjs — l'invariant est testé.
const DIACRITICS = /[ً-ٰٟـۖ-ۭ]/g
const ALEF_WASLA = /ٱ/g

/** Forme bare — regroupe les désinences casuelles d'un même lexème. */
export function bareForm(word: string): string {
  return word.replace(DIACRITICS, '').replace(ALEF_WASLA, 'ا')
}

/** Signes de pause autonomes — pas des mots. */
const WAQF = /^[ـۖ-ۭ]+$/
const ARABIC_LETTER = /[ء-غف-ي]/

/** Les vrais mots d'un verset, dans l'ordre — même filtrage que l'alignement trw. */
export function wordTokens(arText: string): string[] {
  return arText
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !WAQF.test(t) && ARABIC_LETTER.test(t))
}

/** Glose d'un mot du deck dans la langue demandée (fr/en — pas de glose arabe). */
export function glossFor(bare: string, locale: 'fr' | 'en'): string {
  const g = VOCAB_GLOSSARY[bare]
  return g ? g[locale] : ''
}

/** Occurrence d'un mot dans un verset mémorisé — ou null. */
export type VocabAnchor = { s: number; v: number; pos: number }

/**
 * Cherche le mot dans les versets que l'utilisateur connaît : pour chaque verset,
 * la position (1-based parmi les vrais mots) de la première occurrence du mot.
 * Le scan suit l'ordre du Coran — l'ancre est stable d'un jour à l'autre.
 */
export function anchorInVerse(arText: string, bare: string): number | null {
  const tokens = wordTokens(arText)
  for (let i = 0; i < tokens.length; i++) {
    if (bareForm(tokens[i]) === bare) return i + 1
  }
  return null
}

/** Un verset candidat au scan — chargé depuis le JSON de sa sourate. */
export type VerseScan = { s: number; v: number; ar: string }

/**
 * L'ancre d'un mot : la première occurrence (ordre du Coran) dans les versets
 * connus de l'utilisateur, sinon la première occurrence du Coran.
 */
export function chooseAnchor(word: VocabWord, knownVerses: VerseScan[]): VocabAnchor {
  const sorted = [...knownVerses].sort((a, b) => a.s - b.s || a.v - b.v)
  for (const verse of sorted) {
    const pos = anchorInVerse(verse.ar, word.bare)
    if (pos !== null) return { s: verse.s, v: verse.v, pos }
  }
  return word.first
}

/**
 * Les mots candidats à l'introduction, dans l'ordre de priorité : d'abord ceux
 * présents dans les versets connus (synergie mémorisation), puis l'ordre de
 * fréquence — le deck reste la colonne vertébrale.
 */
export function nextNewWords(inRotation: Set<string>, knownVerses: VerseScan[], limit: number): VocabWord[] {
  const remaining = VOCAB_DECK.filter((w) => !inRotation.has(w.bare))
  const anchoredFirst = remaining
    .map((w) => ({ w, anchored: knownVerses.some((v) => anchorInVerse(v.ar, w.bare) !== null) }))
    .sort((a, b) => Number(b.anchored) - Number(a.anchored) || a.w.rank - b.w.rank)
  return anchoredFirst.slice(0, limit).map((x) => x.w)
}
