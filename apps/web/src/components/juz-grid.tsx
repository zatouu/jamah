'use client'

// Grille des 30 ajza avec pastilles d'avancement de la khatma : coche pleine quand
// les deux hizbs du juz sont lus, demi-remplie quand un seul l'est. Le rendu initial
// est identique au serveur (pas de pastille) — l'état local n'apparaît qu'après
// hydratation, sans décalage de mise en page puisque la pastille est en superposition.

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { localePath } from '@/lib/paths'
import { isHizbDone, readingServerSnapshot, readingSnapshot, subscribeReading } from '@/lib/quran/reading-progress'
import juzData from '@/content/quran/juz.json'

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d])

export function JuzGrid({ lang }: { lang: 'fr' | 'ar' | 'en' }) {
  const state = useSyncExternalStore(subscribeReading, readingSnapshot, readingServerSnapshot)

  const badge = (juz: number) => {
    const first = isHizbDone(state, 2 * juz - 1)
    const second = isHizbDone(state, 2 * juz)
    if (!first && !second) return null
    const complete = first && second
    return (
      <span
        aria-hidden="true"
        className={`absolute -end-1.5 -top-1.5 grid size-5 place-items-center rounded-full border text-[0.6rem] ${
          complete ? 'border-forest-700 bg-forest-800 text-ivory' : 'border-forest-700/60 bg-ivory text-forest-700'
        }`}
      >
        {complete ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="size-3">
            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <span className="block size-2 rounded-full bg-forest-700/70" style={{ clipPath: 'inset(0 0 0 50%)' }} />
        )}
      </span>
    )
  }

  return (
    <ol className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
      {juzData.map((j) => (
        <li key={j.juz} className="relative">
          {badge(j.juz)}
          <Link
            href={localePath(lang, `islam/coran/juz/${j.juz}`)}
            className="group flex h-full flex-col items-center rounded-panel border border-line/50 bg-paper/60 px-2 py-3 text-center transition-colors hover:border-forest-600 hover:bg-forest-50"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-forest-800 text-xs font-semibold text-ivory">
              {lang === 'ar' ? toArabicDigits(j.juz) : j.juz}
            </span>
            <span lang="ar" dir="rtl" className="mt-1.5 line-clamp-1 font-arabic text-sm leading-snug text-ink/80">
              {j.nameAr}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
