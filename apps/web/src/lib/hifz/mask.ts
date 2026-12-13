/**
 * Masquage progressif — logique pure, testable.
 *
 * Alignement arabe ↔ translittération : les signes de pause coraniques (waqf)
 * ne sont pas des mots — affichés mais jamais masqués, ils n'entrent pas dans
 * l'alignement. La translittération mot à mot (`trw`, source Quran.com) suit
 * exactement la segmentation des vrais mots arabes : l'index est direct (1:1),
 * sans approximation proportionnelle.
 */

/** Signes de pause / annotations coraniques autonomes (tatweel, waqf U+06D6–U+06ED). */
export const WAQF_TOKEN = /^[ـۖ-ۭ]+$/

export type VerseTokens = {
  /** tous les tokens, signes de pause compris */
  tokens: string[]
  /** position-mot du token i (0-based), ou -1 pour un signe de pause */
  wordPosition: number[]
  /** nombre de vrais mots (= taille attendue de trw) */
  wordCount: number
}

export function tokenizeVerse(arabicText: string): VerseTokens {
  const tokens = arabicText.split(/\s+/).filter(Boolean)
  const wordPosition: number[] = []
  let wordCount = 0
  for (const token of tokens) {
    if (WAQF_TOKEN.test(token)) {
      wordPosition.push(-1)
    } else {
      wordPosition.push(wordCount)
      wordCount++
    }
  }
  return { tokens, wordPosition, wordCount }
}

function hashWord(key: string, index: number): number {
  let h = 2166136261
  const s = `${key}:${index}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Ensemble déterministe des positions-mots masquées — partagé entre l'arabe et la translittération. */
export function maskIndices(wordCount: number, ratio: number, seed: string): Set<number> {
  const count = Math.round(wordCount * Math.min(1, Math.max(0, ratio)))
  if (count === 0) return new Set<number>()
  const order = Array.from({ length: wordCount }, (_, i) => i).sort((a, b) => hashWord(seed, a) - hashWord(seed, b))
  return new Set(order.slice(0, count))
}
