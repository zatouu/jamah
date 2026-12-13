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

export function MaskedVerse({ text, ratio, seed, className }: { text: string; ratio: number; seed: string; className?: string }) {
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text])
  const maskedCount = Math.round(words.length * Math.min(1, Math.max(0, ratio)))
  const masked = useMemo(() => {
    if (maskedCount === 0) return new Set<number>()
    const order = words.map((_, i) => i).sort((a, b) => hashWord(seed, a) - hashWord(seed, b))
    return new Set(order.slice(0, maskedCount))
  }, [words, maskedCount, seed])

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
