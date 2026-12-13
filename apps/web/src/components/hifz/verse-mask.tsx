import { useMemo } from 'react'
import { maskIndices, tokenizeVerse } from '@/lib/hifz/mask'

/**
 * Verset en arabe avec masquage progressif — cœur de la méthode.
 * Les mots masqués gardent leur place (blocs colorés opaques) : l'œil conserve
 * la géographie du verset, la mémoire fournit les mots.
 * Sélection déterministe par verset : un mot masqué à 30 % l'est encore à 60 %.
 * Les signes de pause (waqf) restent toujours visibles — ce ne sont pas des mots.
 */

export function useVerseMask(arabicText: string, ratio: number, seed: string) {
  const { tokens, wordPosition, wordCount } = useMemo(() => tokenizeVerse(arabicText), [arabicText])
  const masked = useMemo(() => maskIndices(wordCount, ratio, seed), [wordCount, ratio, seed])
  return { tokens, wordPosition, wordCount, masked }
}

export function MaskedVerse({ text, ratio, seed, className }: { text: string; ratio: number; seed: string; className?: string }) {
  const { tokens, wordPosition, masked } = useVerseMask(text, ratio, seed)

  return (
    <span lang="ar" dir="rtl" className={className}>
      {tokens.map((token, i) => {
        const pos = wordPosition[i]
        const hidden = pos >= 0 && masked.has(pos)
        return (
          <span key={i}>
            {hidden ? (
              <span className="inline-block select-none rounded-md bg-forest-800/85 align-middle" style={{ width: `${Math.max(1.1, token.length * 0.62)}em`, height: '1em', transform: 'translateY(0.18em)' }} aria-hidden />
            ) : (
              token
            )}{' '}
          </span>
        )
      })}
    </span>
  )
}

/**
 * Translittération mot à mot masquée en synchronisation exacte avec l'arabe :
 * `words` est le trw aligné (source Quran.com), le mot j disparaît si et seulement
 * si le j-ème mot arabe est masqué — c'est le même doigt qui efface les deux couches.
 */
export function MaskedTransliteration({ words, masked, className }: { words: string[]; masked: Set<number>; className?: string }) {
  if (words.length === 0) return null

  return (
    <span dir="ltr" className={className}>
      {words.map((word, j) => (
        <span key={j}>
          {masked.has(j) ? (
            <span className="inline-block select-none rounded bg-ochre/45 align-middle" style={{ width: `${Math.max(1, word.length * 0.55)}em`, height: '0.85em', transform: 'translateY(0.12em)' }} aria-hidden />
          ) : (
            word
          )}{' '}
        </span>
      ))}
    </span>
  )
}

/**
 * Repli pour les textes sans translittération alignée mot à mot (rare : un verset
 * du Coran, et les futurs poèmes tant que leur alignement n'est pas établi).
 * Approximation proportionnelle — imparfaite, mais la seule possible sans données.
 */
export function MaskedTransliterationApprox({ text, arabicWordCount, masked, className }: { text: string; arabicWordCount: number; masked: Set<number>; className?: string }) {
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text])
  if (words.length === 0) return null

  return (
    <span dir="ltr" className={className}>
      {words.map((word, j) => {
        // propriétaire arabe positionnel approximatif de ce mot de translittération
        const owner = Math.min(arabicWordCount - 1, Math.floor((j * arabicWordCount) / words.length))
        const hidden = masked.has(owner)
        return (
          <span key={j}>
            {hidden ? (
              <span className="inline-block select-none rounded bg-ochre/45 align-middle" style={{ width: `${Math.max(1, word.length * 0.55)}em`, height: '0.85em', transform: 'translateY(0.12em)' }} aria-hidden />
            ) : (
              word
            )}{' '}
          </span>
        )
      })}
    </span>
  )
}
