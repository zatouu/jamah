'use client'

import { useEffect, useMemo, useState } from 'react'
import type { HifzLabels } from '@/lib/hifz/labels'
import type { VocabEntry } from '@/lib/hifz/types'
import { hifzStore } from '@/lib/hifz/db'
import { gradeStep, nextReview } from '@/lib/hifz/srs'
import { pauseVerse, playVerse, verseAudioUrl, globalAyahNumber, type ReciterId } from '@/lib/hifz/audio'
import { wordTokens, type VocabAnchor, type VocabWord } from '@/lib/hifz/vocabulary'
import { ListenButton } from './listen-button'

/**
 * Session de vocabulaire — une carte par mot : le mot dans son verset d'ancrage,
 * sens caché ; on récite le sens de mémoire puis on se corrige. Les mots nouveaux
 * sont d'abord découverts avec leur sens. Même calendrier espacé que les versets.
 */

export type VocabCard = {
  word: VocabWord
  anchor: VocabAnchor
  /** nouveau mot : découverte avec le sens avant le test */
  isNew: boolean
  gloss: string
}

type VerseData = { n: number; ar: string; tr?: string; trw?: string[]; fr?: string; en?: string }

async function loadSurahVerses(n: number): Promise<VerseData[] | null> {
  try {
    const data = (await import(`@/content/quran/surah-${n}.json`)).default as unknown as { verses: VerseData[] }
    return data.verses
  } catch {
    return null
  }
}

type Phase = 'discover' | 'test' | 'done'

type SurahIndexMeta = Array<{ surah: number; verseCount: number }>

export function VocabSession({
  cards,
  reciter,
  labels,
  locale,
  surahIndex,
  onDone,
}: {
  cards: VocabCard[]
  reciter: ReciterId
  labels: HifzLabels
  locale: 'fr' | 'en' | 'ar'
  surahIndex: SurahIndexMeta
  onDone: () => void
}) {
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>(cards[0]?.isNew ? 'discover' : 'test')
  const [revealed, setRevealed] = useState(false)
  const [versesCache, setVersesCache] = useState<Record<number, VerseData[] | null>>({})

  const card = cards[index]

  // charge les versets d'ancrage des cartes — une sourate n'est lue qu'une fois
  useEffect(() => {
    const needed = [...new Set(cards.map((c) => c.anchor.s))]
    let cancelled = false
    for (const s of needed) {
      if (versesCache[s] !== undefined) continue
      void loadSurahVerses(s).then((verses) => {
        if (cancelled) return
        setVersesCache((prev) => (prev[s] !== undefined ? prev : { ...prev, [s]: verses }))
      })
    }
    return () => {
      cancelled = true
    }
  }, [cards, versesCache])

  const verse = useMemo(() => {
    if (!card) return null
    const verses = versesCache[card.anchor.s]
    return verses?.find((v) => v.n === card.anchor.v) ?? null
  }, [card, versesCache])

  const audioGlobal = useMemo(() => {
    if (!card) return null
    return globalAyahNumber(surahIndex, card.anchor.s, card.anchor.v)
  }, [card, surahIndex])
  const audioUrl = audioGlobal ? verseAudioUrl(reciter, audioGlobal) : null

  // l'écoute du verset d'ancrage à la découverte ; silence pendant le rappel de mémoire
  useEffect(() => {
    if (!audioUrl) return
    if (phase === 'discover') playVerse(audioUrl)
    else pauseVerse()
  }, [phase, audioUrl])
  useEffect(() => () => pauseVerse(), [])

  if (!card) return null

  const tokens = verse ? wordTokens(verse.ar) : []
  const surfaceToken = tokens[card.anchor.pos - 1] ?? card.word.citation
  const translit = verse?.trw?.[card.anchor.pos - 1] ?? ''
  const translation = verse ? (locale === 'en' ? verse.en : verse.fr) : null

  function advance() {
    if (index + 1 < cards.length) {
      const next = cards[index + 1]
      setIndex(index + 1)
      setPhase(next.isNew ? 'discover' : 'test')
      setRevealed(false)
    } else {
      setPhase('done')
    }
  }

  async function grade(gradeValue: 'known' | 'fragile') {
    const existing = (await hifzStore.vocabEntries()).find((e) => e.key === card.word.bare)
    const step = gradeStep(existing?.step ?? 0, gradeValue)
    const entry: VocabEntry = {
      key: card.word.bare,
      step,
      due: nextReview(step),
      introducedAt: existing?.introducedAt ?? Date.now(),
      updatedAt: Date.now(),
    }
    await hifzStore.putVocabEntry(entry)
    advance()
  }

  if (phase === 'done') {
    return (
      <div className="rounded-card border border-line bg-paper p-6 text-center">
        <p className="font-display text-xl text-forest-900">{labels.sessionDone}</p>
        <p className="mt-2 text-sm text-muted">{labels.sessionDoneDetail}</p>
        <button type="button" onClick={onDone} className="mt-5 rounded-full bg-forest-800 px-5 py-2 text-sm font-medium text-ivory hover:bg-forest-900">
          {labels.backToHub}
        </button>
      </div>
    )
  }

  return (
    <div className="rounded-card border border-line bg-paper p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span>
          {index + 1}/{cards.length}
          {' · '}
          {labels.vocabRank.replace('{rank}', String(card.word.rank)).replace('{count}', String(card.word.count))}
        </span>
        <button type="button" onClick={onDone} className="rounded-full border border-line px-3 py-1 hover:bg-forest-50">
          {labels.finishSession}
        </button>
      </div>

      {/* le mot dans son verset d'ancrage — le contexte est le mnémonique */}
      {verse ? (
        <div className="mt-5">
          <p lang="ar" dir="rtl" className="font-display text-[1.5rem] leading-[2.3] text-ink md:text-[1.7rem]">
            {tokens.map((tok, i) => (
              <span key={i}>
                <span className={i + 1 === card.anchor.pos ? 'rounded bg-ochre/25 px-0.5 box-decoration-clone' : ''}>{tok}</span>{' '}
              </span>
            ))}
          </p>
          {verse.trw && (
            <p className="mt-2 text-[0.95rem] italic leading-relaxed text-muted">
              {verse.trw.map((t, i) => (
                <span key={i}>
                  <span className={i + 1 === card.anchor.pos ? 'font-semibold text-ochre' : ''}>{t}</span>{' '}
                </span>
              ))}
            </p>
          )}
        </div>
      ) : (
        <p lang="ar" dir="rtl" className="mt-5 font-display text-3xl text-ink">
          {card.word.citation}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span lang="ar" dir="rtl" className="rounded-lg bg-forest-50 px-3 py-1 font-display text-xl text-forest-900">
          {surfaceToken}
        </span>
        {translit && <span className="text-sm italic text-muted">{translit}</span>}
        {audioUrl && <ListenButton url={audioUrl} label={labels.listen} />}
      </div>

      {phase === 'discover' ? (
        <div className="mt-5 rounded-xl bg-ochre/10 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ochre">{labels.vocabMeaning}</p>
          <p className="mt-1 text-lg text-ink">{card.gloss}</p>
          {translation && <p className="mt-2 text-sm text-muted">{translation}</p>}
          <button type="button" onClick={() => setPhase('test')} className="mt-4 rounded-full bg-forest-800 px-5 py-2 text-sm font-medium text-ivory hover:bg-forest-900">
            {labels.vocabTestNow}
          </button>
        </div>
      ) : !revealed ? (
        <div className="mt-5">
          <p className="text-sm text-muted">{labels.vocabRecallHint}</p>
          <button type="button" onClick={() => setRevealed(true)} className="mt-3 rounded-full border border-forest-700/50 px-5 py-2 text-sm font-medium text-forest-800 hover:bg-forest-50">
            {labels.reveal}
          </button>
        </div>
      ) : (
        <div className="mt-5">
          <div className="rounded-xl bg-ochre/10 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ochre">{labels.vocabMeaning}</p>
            <p className="mt-1 text-lg text-ink">{card.gloss}</p>
            {translation && <p className="mt-2 text-sm text-muted">{translation}</p>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void grade('known')} className="rounded-full bg-forest-800 px-5 py-2 text-sm font-medium text-ivory hover:bg-forest-900">
              {labels.iKnow}
            </button>
            <button type="button" onClick={() => void grade('fragile')} className="rounded-full border border-ochre/60 px-5 py-2 text-sm font-medium text-ochre hover:bg-ochre/10">
              {labels.fragile}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
