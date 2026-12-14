'use client'

import { useEffect, useMemo, useState } from 'react'
import type { HifzLabels } from '@/lib/hifz/labels'
import type { Entry, VocabEntry } from '@/lib/hifz/types'
import { hifzStore } from '@/lib/hifz/db'
import { isDueToday, KNOWN_STEP } from '@/lib/hifz/srs'
import type { ReciterId } from '@/lib/hifz/audio'
import { VOCAB_DECK, VOCAB_COVERAGE, chooseAnchor, glossFor, nextNewWords, type VerseScan } from '@/lib/hifz/vocabulary'
import { VocabSession, type VocabCard } from './vocab-session'

/**
 * Section vocabulaire du tableau de bord — la rotation des 300 mots fréquents.
 * Les mots entrent par ordre de fréquence, sauf ceux déjà croisés dans les versets
 * mémorisés qui passent devant ; chaque carte s'ancre dans un verset connu si possible.
 */

/** Nouveaux mots introduits par session — le rythme des cercles, sans surcharge. */
const NEW_PER_SESSION = 5

type ScanCache = Record<number, Record<number, string> | null>

async function loadVerseTexts(n: number): Promise<Record<number, string> | null> {
  try {
    const data = (await import(`@/content/quran/surah-${n}.json`)).default as unknown as { verses: Array<{ n: number; ar: string }> }
    return Object.fromEntries(data.verses.map((v) => [v.n, v.ar]))
  } catch {
    return null
  }
}

export function VocabSection({
  locale,
  labels,
  reciter,
  verseEntries,
  surahIndex,
}: {
  locale: 'fr' | 'en' | 'ar'
  labels: HifzLabels
  reciter: ReciterId
  verseEntries: Entry[]
  surahIndex: Array<{ surah: number; verseCount: number }>
}) {
  const [rotation, setRotation] = useState<VocabEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [scan, setScan] = useState<VerseScan[]>([])
  const [cards, setCards] = useState<VocabCard[] | null>(null)

  // versets connus : toutes les sourates où l'utilisateur a des entrées — le scan
  // d'ancrage se limite à ces versets, le reste du Coran n'est pas chargé
  useEffect(() => {
    let cancelled = false
    const quranEntries = verseEntries.filter((e) => e.kind === 'quran')
    const surahs = [...new Set(quranEntries.map((e) => e.ref))]
    // .then toujours asynchrone — jamais de setState synchrone dans l'effet
    void Promise.all(surahs.map((s) => loadVerseTexts(s))).then((results) => {
      if (cancelled) return
      const cache: ScanCache = Object.fromEntries(surahs.map((s, i) => [s, results[i]]))
      const verses: VerseScan[] = []
      for (const e of quranEntries) {
        const ar = cache[e.ref]?.[e.n]
        if (ar) verses.push({ s: e.ref, v: e.n, ar })
      }
      setScan(verses)
    })
    return () => {
      cancelled = true
    }
  }, [verseEntries])

  useEffect(() => {
    let cancelled = false
    void hifzStore.vocabEntries().then((entries) => {
      if (!cancelled) {
        setRotation(entries)
        setLoaded(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const inRotation = useMemo(() => new Set(rotation.map((e) => e.key)), [rotation])
  const due = rotation.filter((e) => isDueToday(e.due))
  const knownCount = rotation.filter((e) => e.step >= KNOWN_STEP).length
  const glossLocale = locale === 'en' ? 'en' : 'fr'

  function buildCards(includeNew: boolean): VocabCard[] {
    const byKey = new Map(VOCAB_DECK.map((w) => [w.bare, w]))
    const reviewCards: VocabCard[] = due
      .map((e) => byKey.get(e.key))
      .filter((w): w is NonNullable<typeof w> => !!w)
      .sort((a, b) => a.rank - b.rank)
      .map((word) => ({ word, anchor: chooseAnchor(word, scan), isNew: false, gloss: glossFor(word.bare, glossLocale) }))
    if (!includeNew) return reviewCards
    const fresh = nextNewWords(inRotation, scan, NEW_PER_SESSION).map((word) => ({
      word,
      anchor: chooseAnchor(word, scan),
      isNew: true,
      gloss: glossFor(word.bare, glossLocale),
    }))
    return [...reviewCards, ...fresh]
  }

  async function closeSession() {
    setCards(null)
    setRotation(await hifzStore.vocabEntries())
  }

  if (!loaded) return null

  if (cards) {
    return <VocabSession cards={cards} reciter={reciter} labels={labels} locale={locale} surahIndex={surahIndex} onDone={() => void closeSession()} />
  }

  const remaining = VOCAB_DECK.length - inRotation.size
  const started = inRotation.size > 0

  return (
    <section className="mt-8 rounded-card border border-line bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg text-forest-900">{labels.vocabTitle}</h2>
        <span className="text-xs text-muted">{labels.vocabCoverage.replace('{coverage}', String(VOCAB_COVERAGE))}</span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{labels.vocabIntro}</p>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        {started ? (
          <>
            <span className="text-ink">
              <strong className="font-semibold">{inRotation.size}</strong>/<span>{VOCAB_DECK.length}</span> {labels.vocabInRotation}
            </span>
            {knownCount > 0 && (
              <span className="text-forest-700">
                {knownCount} {labels.vocabKnown}
              </span>
            )}
            {due.length > 0 && (
              <span className="font-medium text-ochre">
                {due.length} {labels.vocabDue}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted">{remaining} {labels.vocabToDiscover}</span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {(due.length > 0 || remaining > 0) && (
          <button
            type="button"
            onClick={() => setCards(buildCards(true))}
            className="rounded-full bg-forest-800 px-5 py-2 text-sm font-medium text-ivory shadow-sm transition-colors hover:bg-forest-900"
          >
            {due.length > 0 ? labels.vocabReviewSession : labels.vocabStartSession}
          </button>
        )}
      </div>
    </section>
  )
}
