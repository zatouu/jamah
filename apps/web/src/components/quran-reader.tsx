'use client'

import { ReadingProgress } from '@/components/reading-progress'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ListenQueueButton, LoopToggle, RateCycler } from '@/components/hifz/player-controls'
import { globalAyahNumber, loadReciter, queueState, subscribeAudio, verseAudioUrl, type ReciterId } from '@/lib/hifz/audio'
import type { HifzLabels } from '@/lib/hifz/labels'
import indexData from '@/content/quran/index.json'

type Verse = { n: number; ar: string; fr: string; en: string; tr: string; juz: number }
type Props = {
  surah: number
  hifz: HifzLabels
  nameFr: string
  nameAr: string
  nameMeaning?: string
  revelation: string
  verseCount: number
  bismillah: string | null
  verses: Verse[]
  translationLang: 'fr' | 'en'
  labels: { arabic: string; french: string; transliteration: string; verses: string; tr: string; fr: string; en: string }
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d])

export function QuranReader({ surah, hifz, nameFr, nameAr, nameMeaning, revelation, verseCount, bismillah, verses, translationLang, labels }: Props) {
  // La traduction suit la langue d'interface : anglais en /en/, français sinon ;
  // repli sur le français pour un verset sans anglais (ne devrait pas arriver).
  const trans = (v: Verse) => (translationLang === 'en' && v.en ? v.en : v.fr)
  const [showAr, setShowAr] = useState(true)
  const [showFr, setShowFr] = useState(true)
  const [showTr, setShowTr] = useState(false)
  const [highlight, setHighlight] = useState<[number, number] | null>(null)

  // recitateur : preference persistante — initialiseur paresseux, les url audio
  // ne touchent jamais le DOM, le rendu serveur et client restent identiques
  const [reciter] = useState<ReciterId>(() => loadReciter())

  const audioUrls = useMemo(
    () => verses.map((v) => verseAudioUrl(reciter, globalAyahNumber(indexData, surah, v.n)!)),
    [reciter, verses, surah]
  )

  // suivi visuel de l'ecoute continue : le verset en cours est mis en valeur
  // et ramene a l'ecran quand il en sort — la lecture suit la recitation
  const queue = useSyncExternalStore(subscribeAudio, queueState, queueState)
  const activeVerse = queue.active && queue.url ? audioUrls.indexOf(queue.url) + 1 || null : null
  useEffect(() => {
    if (!activeVerse) return
    const target = document.getElementById(`v${activeVerse}`)
    if (!target) return
    const r = target.getBoundingClientRect()
    if (r.top < 0 || r.bottom > window.innerHeight) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [activeVerse])
  const playing = (n: number) => activeVerse === n

  // Arrivée depuis la recherche (#v42, éventuellement ?passage=42-44) : on surligne
  // le passage visé dans les trois rendus et on corrige le défilement une fois les
  // polices chargées — l'ancre native du navigateur se calcule avant elles, sur une
  // hauteur de lignes provisoire, et tombe à côté.
  useEffect(() => {
    const parse = (): [number, number] | null => {
      const m = window.location.hash.match(/^#v(\d+)$/)
      if (!m) return null
      const start = Number(m[1])
      const range = new URLSearchParams(window.location.search).get('passage')?.match(/^(\d+)-(\d+)$/)
      if (range && Number(range[1]) === start) return [start, Math.max(start, Number(range[2]))]
      return [start, start]
    }
    const apply = () => setHighlight(parse())
    apply()
    window.addEventListener('hashchange', apply)
    let corrected = false
    const correctScroll = () => {
      if (corrected) return
      corrected = true
      const m = window.location.hash.match(/^#v(\d+)$/)
      const el = m && document.getElementById(`v${m[1]}`)
      if (el && Math.abs(el.getBoundingClientRect().top - 128) > 90) {
        el.scrollIntoView({ block: 'start' })
      }
    }
    document.fonts?.ready.then(() => correctScroll()).catch(() => {})
    const fallback = window.setTimeout(correctScroll, 1500)
    return () => {
      window.removeEventListener('hashchange', apply)
      window.clearTimeout(fallback)
    }
  }, [])

  const toggle = (key: 'ar' | 'fr' | 'tr') => {
    if (key === 'ar') setShowAr((v) => !v)
    if (key === 'fr') setShowFr((v) => !v)
    if (key === 'tr') setShowTr((v) => !v)
  }
  const pill = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
      active ? 'border-forest-700 bg-forest-800 text-ivory' : 'border-line bg-paper/70 text-ink/70 hover:border-forest-600'
    }`
  const inHighlight = (n: number) => highlight !== null && n >= highlight[0] && n <= highlight[1]
  const hl = (n: number) =>
    inHighlight(n)
      ? ' rounded bg-ochre/25 box-decoration-clone transition-colors'
      : playing(n)
        ? ' rounded bg-forest-700/15 box-decoration-clone transition-colors'
        : ''

  return (
    <div>
      <ReadingProgress />
      <div className="sticky top-16 z-30 -mx-4 border-b border-line/60 bg-ivory/95 px-4 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => toggle('ar')} className={pill(showAr)} aria-pressed={showAr}>
            {labels.arabic}
          </button>
          <button type="button" onClick={() => toggle('fr')} className={pill(showFr)} aria-pressed={showFr}>
            {labels.french}
          </button>
          <button type="button" onClick={() => toggle('tr')} className={pill(showTr)} aria-pressed={showTr}>
            {labels.transliteration}
          </button>
          {audioUrls.length > 0 && (
            <span className="ms-1 flex items-center gap-1.5 border-s border-line/70 ps-2.5">
              <ListenQueueButton urls={audioUrls} label={hifz.listenSurah} continueBeyond />
              <LoopToggle label={hifz.loop} />
              <RateCycler label={hifz.speed} />
            </span>
          )}
        </div>
      </div>

      <header className="mt-8 text-center">
        <p className="font-display text-3xl text-forest-900 md:text-4xl" lang="ar" dir="rtl">
          {nameAr}
        </p>
        <p className="mt-2 text-sm text-muted">
          {nameFr}
          {nameMeaning ? <span className="italic"> — {nameMeaning}</span> : null} · {verseCount} {labels.verses} · {revelation === 'Meccan' ? 'Mecquoise' : 'Médinoise'}
        </p>
      </header>

      {bismillah && (
        <div className="mt-8 text-center">
          <p className="font-display text-2xl leading-relaxed text-forest-900" lang="ar" dir="rtl">
            {bismillah}
          </p>
          {showTr && <p className="mt-1 text-sm italic text-ink/70">{labels.tr}</p>}
          {showFr && <p className="mt-1 text-sm text-ink/80">{translationLang === 'en' ? labels.en : labels.fr}</p>}
        </div>
      )}

      {showTr ? (
        <ol className="mt-8 space-y-7">
          {verses.map((v) => (
            <li key={v.n} id={`v${v.n}`} className={`scroll-mt-32 rounded-xl px-3 py-3 -mx-3${inHighlight(v.n) ? ' bg-ochre/15 ring-1 ring-ochre/30' : playing(v.n) ? ' bg-forest-700/10 ring-1 ring-forest-700/40' : ''}`}>
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-grid size-7 place-items-center rounded-full border border-ochre/50 text-[0.85rem] text-ochre">
                  {toArabicDigits(v.n)}
                </span>
                <span className="text-xs tabular-nums text-muted">[{v.n}]</span>
              </div>
              {showAr && (
                <p lang="ar" dir="rtl" className="text-right font-display text-[1.45rem] leading-[2.2] text-ink md:text-[1.65rem]">
                  {v.ar}
                </p>
              )}
              <p className={`text-[0.98rem] italic leading-relaxed text-ink/75${showAr ? ' mt-2' : ''}`}>{v.tr}</p>
              {showFr && <p className="mt-1.5 text-[1.02rem] leading-relaxed text-ink/90">{trans(v)}</p>}
            </li>
          ))}
        </ol>
      ) : null}

      {!showTr && showAr && (
        <section aria-label={labels.arabic} className="mt-8">
          <p lang="ar" dir="rtl" className="text-justify font-display text-[1.55rem] leading-[2.6] text-ink md:text-[1.8rem]">
            {verses.map((v) => (
              <span key={v.n} id={`v${v.n}`} className={`scroll-mt-32${hl(v.n)}`}>
                {v.ar}{' '}
                <span className="inline-grid size-7 translate-y-1 place-items-center rounded-full border border-ochre/50 align-middle text-[0.85rem] text-ochre">
                  {toArabicDigits(v.n)}
                </span>{' '}
              </span>
            ))}
          </p>
        </section>
      )}


      {!showTr && showFr && (
        <section aria-label={labels.french} className="mt-8">
          <p className="text-[1.05rem] leading-[2] text-ink/90">
            {verses.map((v) => (
              <span key={v.n} className={hl(v.n)}>
                <a href={`#v${v.n}`} className="font-display text-[0.8rem] text-ochre">
                  [{v.n}]
                </a>{' '}
                {trans(v)}{' '}
              </span>
            ))}
          </p>
        </section>
      )}
    </div>
  )
}
