'use client'

import { ReadingProgress } from '@/components/reading-progress'

import { useEffect, useState } from 'react'

type Hadith = { n: number; ar: string; fr: string; en: string }
type Props = {
  collection: string
  section: number
  nameFr: string
  nameAr: string
  hadiths: Hadith[]
  bookName?: string
  translationLang: 'fr' | 'en'
  labels: { arabic: string; french: string; hadiths: string; book: string }
}

export function HadithReader({ nameFr, nameAr, section, bookName, hadiths, translationLang, labels }: Props) {
  // traduction selon la langue d'interface, repli français si l'anglais manque (102 hadiths)
  const trans = (h: Hadith) => (translationLang === 'en' && h.en ? h.en : h.fr)
  const [showAr, setShowAr] = useState(true)
  const [showFr, setShowFr] = useState(true)

  // Arrivée depuis la recherche (#h2751) : correction du défilement après chargement
  // des polices — l'ancre native se calcule sur une hauteur provisoire.
  useEffect(() => {
    if (!/^#h\d+$/.test(window.location.hash)) return
    const el = document.getElementById(window.location.hash.slice(1))
    if (!el) return
    let corrected = false
    const correctScroll = () => {
      if (corrected) return
      corrected = true
      if (Math.abs(el.getBoundingClientRect().top - 128) > 90) el.scrollIntoView({ block: 'start' })
    }
    document.fonts?.ready.then(() => correctScroll()).catch(() => {})
    const fallback = window.setTimeout(correctScroll, 1500)
    return () => window.clearTimeout(fallback)
  }, [])

  const pill = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
      active ? 'border-forest-700 bg-forest-800 text-ivory' : 'border-line bg-paper/70 text-ink/70 hover:border-forest-600'
    }`

  return (
    <div>
      <ReadingProgress />
      <div className="sticky top-16 z-30 -mx-4 border-b border-line/60 bg-ivory/95 px-4 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => setShowAr((v) => !v)} className={pill(showAr)} aria-pressed={showAr}>
            {labels.arabic}
          </button>
          <button type="button" onClick={() => setShowFr((v) => !v)} className={pill(showFr)} aria-pressed={showFr}>
            {labels.french}
          </button>
        </div>
      </div>

      <header className="mt-8 text-center">
        <h1 className="font-serif text-3xl font-semibold text-ink">{nameFr}</h1>
        <p lang="ar" dir="rtl" className="mt-2 font-arabic text-2xl text-ink/90">
          {nameAr}
        </p>
        <p className="mt-2 text-sm text-muted">
          {labels.book} {section}
          {bookName ? <span className="italic"> — {bookName}</span> : null} · {hadiths.length} {labels.hadiths}
        </p>
      </header>

      <ol className="mt-10 space-y-8">
        {hadiths.map((hadith) => (
          <li
            key={hadith.n}
            id={`h${hadith.n}`}
            className="scroll-mt-32 rounded-panel border border-line/50 bg-paper/60 p-5 transition-colors target:border-ochre/70 target:bg-ochre/15 target:shadow-md"
          >
            <div className="mb-3 flex items-center gap-2">
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-forest-800 px-2 text-sm font-semibold text-ivory">
                {hadith.n}
              </span>
              <span className="text-xs uppercase tracking-wide text-muted">{nameFr}</span>
            </div>
            {showAr && hadith.ar && (
              <p lang="ar" dir="rtl" className="font-arabic text-xl leading-loose text-ink">
                {hadith.ar}
              </p>
            )}
            {showFr && (
              <p className={`text-base leading-relaxed text-ink/90 ${showAr && hadith.ar ? 'mt-3' : ''}`}>{trans(hadith)}</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
