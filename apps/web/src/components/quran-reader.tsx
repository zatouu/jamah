'use client'

import { useState } from 'react'

type Verse = { n: number; ar: string; fr: string; tr: string; juz: number }
type Props = {
  surah: number
  nameFr: string
  nameAr: string
  revelation: string
  verseCount: number
  bismillah: string | null
  verses: Verse[]
  labels: { arabic: string; french: string; transliteration: string; verses: string }
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d])

export function QuranReader({ nameFr, nameAr, revelation, verseCount, bismillah, verses, labels }: Props) {
  const [showAr, setShowAr] = useState(true)
  const [showFr, setShowFr] = useState(true)
  const [showTr, setShowTr] = useState(false)

  const toggle = (key: 'ar' | 'fr' | 'tr') => {
    if (key === 'ar') setShowAr((v) => !v)
    if (key === 'fr') setShowFr((v) => !v)
    if (key === 'tr') setShowTr((v) => !v)
  }
  const pill = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
      active ? 'border-forest-700 bg-forest-800 text-ivory' : 'border-line bg-paper/70 text-ink/70 hover:border-forest-600'
    }`

  return (
    <div>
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
        </div>
      </div>

      <header className="mt-8 text-center">
        <p className="font-display text-3xl text-forest-900 md:text-4xl" lang="ar" dir="rtl">
          {nameAr}
        </p>
        <p className="mt-2 text-sm text-muted">
          {nameFr} · {verseCount} {labels.verses} · {revelation === 'Meccan' ? 'Mecquoise' : 'Médinoise'}
        </p>
      </header>

      {bismillah && (
        <p className="mt-8 text-center font-display text-2xl leading-relaxed text-forest-900" lang="ar" dir="rtl">
          {bismillah}
        </p>
      )}

      {showAr && (
        <section aria-label={labels.arabic} className="mt-8">
          <p lang="ar" dir="rtl" className="text-justify font-display text-[1.55rem] leading-[2.6] text-ink md:text-[1.8rem]">
            {verses.map((v) => (
              <span key={v.n} id={`v${v.n}`}>
                {v.ar}{' '}
                <span className="inline-grid size-7 translate-y-1 place-items-center rounded-full border border-ochre/50 align-middle text-[0.85rem] text-ochre">
                  {toArabicDigits(v.n)}
                </span>{' '}
              </span>
            ))}
          </p>
        </section>
      )}

      {showTr && (
        <section aria-label={labels.transliteration} className="mt-8 rounded-[1.25rem] border border-line/70 bg-paper/50 p-5">
          <p className="text-[1.05rem] italic leading-[2.1] text-ink/85">
            {verses.map((v) => (
              <span key={v.n}>
                <a href={`#v${v.n}`} className="font-display text-[0.8rem] not-italic text-ochre">
                  [{v.n}]
                </a>{' '}
                {v.tr}{' '}
              </span>
            ))}
          </p>
        </section>
      )}

      {showFr && (
        <section aria-label={labels.french} className="mt-8">
          <p className="text-[1.05rem] leading-[2] text-ink/90">
            {verses.map((v) => (
              <span key={v.n}>
                <a href={`#v${v.n}`} className="font-display text-[0.8rem] text-ochre">
                  [{v.n}]
                </a>{' '}
                {v.fr}{' '}
              </span>
            ))}
          </p>
        </section>
      )}
    </div>
  )
}
