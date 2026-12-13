import { useMemo } from 'react'

/**
 * Verset en arabe avec masquage progressif — cœur de la méthode.
 * Les mots masqués gardent leur place (blocs colorés opaques) : l'œil conserve
 * la géographie du verset, la mémoire fournit les mots.
 * Sélection déterministe par verset : un mot masqué à 30 % l'est encore à 60 %.
 */

function hashWord(key: string, index: number): number {
  let h = 2166136261
  const s = `${key}:${index}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Ensemble déterministe des index masqués — partagé entre l'arabe et la translittération. */
export function maskIndices(wordCount: number, ratio: number, seed: string): Set<number> {
  const count = Math.round(wordCount * Math.min(1, Math.max(0, ratio)))
  if (count === 0) return new Set<number>()
  const order = Array.from({ length: wordCount }, (_, i) => i).sort((a, b) => hashWord(seed, a) - hashWord(seed, b))
  return new Set(order.slice(0, count))
}

export function useVerseMask(arabicText: string, ratio: number, seed: string) {
  const words = useMemo(() => arabicText.split(/\s+/).filter(Boolean), [arabicText])
  const masked = useMemo(() => maskIndices(words.length, ratio, seed), [words.length, ratio, seed])
  return { words, masked }
}

export function MaskedVerse({ text, ratio, seed, className }: { text: string; ratio: number; seed: string; className?: string }) {
  const { words, masked } = useVerseMask(text, ratio, seed)

  return (
    <span lang="ar" dir="rtl" className={className}>
      {words.map((word, i) => (
        <span key={i}>
          {masked.has(i) ? (
            <span className="inline-block select-none rounded-md bg-forest-800/85 align-middle" style={{ width: `${Math.max(1.1, word.length * 0.62)}em`, height: '1em', transform: 'translateY(0.18em)' }} aria-hidden />
          ) : (
            word
          )}{' '}
        </span>
      ))}
    </span>
  )
}

/**
 * Translittération masquée en synchronisation avec l'arabe — essentiel pour les
 * apprenants qui ne lisent pas l'écriture arabe : quand un mot arabe disparaît,
 * sa translittération disparaît aussi, sinon le masquage ne force pas la mémoire.
 * L'alignement est positionnel (le i-ème mot arabe possède la tranche correspondante
 * des mots de translittération) : les deux textes suivent le même ordre.
 */
export function MaskedTransliteration({ text, arabicWordCount, masked, className }: { text: string; arabicWordCount: number; masked: Set<number>; className?: string }) {
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text])
  if (words.length === 0) return null

  return (
    <span dir="ltr" className={className}>
      {words.map((word, j) => {
        // propriétaire arabe positionnel de ce mot de translittération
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
