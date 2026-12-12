'use client'

import { useState } from 'react'

type Hadith = { n: number; ar: string; fr: string }
type Props = {
  collection: string
  section: number
  nameFr: string
  nameAr: string
  hadiths: Hadith[]
  labels: { arabic: string; french: string; hadiths: string; book: string }
}

export function HadithReader({ nameFr, nameAr, section, hadiths, labels }: Props) {
  const [showAr, setShowAr] = useState(true)
  const [showFr, setShowFr] = useState(true)

  const pill = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
      active ? 'border-forest-700 bg-forest-800 text-ivory' : 'border-line bg-paper/70 text-ink/70 hover:border-forest-600'
    }`

  return (
    <div>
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
          {labels.book} {section} · {hadiths.length} {labels.hadiths}
        </p>
      </header>

      <ol className="mt-10 space-y-8">
        {hadiths.map((hadith) => (
          <li
            key={hadith.n}
            id={`h${hadith.n}`}
            className="scroll-mt-32 rounded-panel border border-line/50 bg-paper/60 p-5 target:border-forest-600 target:bg-forest-50/60"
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
              <p className={`text-base leading-relaxed text-ink/90 ${showAr && hadith.ar ? 'mt-3' : ''}`}>{hadith.fr}</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
