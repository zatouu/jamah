'use client'

// Grille des 30 ajza avec pastilles d'avancement de la khatma : coche pleine quand
// les deux hizbs du juz sont lus, demi-remplie quand un seul l'est. Le rendu initial
// est identique au serveur (pas de pastille) — l'état local n'apparaît qu'après
// hydratation, sans décalage de mise en page puisque la pastille est en superposition.

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { localePath } from '@/lib/paths'
import { isHizbDone, readingServerSnapshot, readingSnapshot, subscribeReading } from '@/lib/quran/reading-progress'
import indexData from '@/content/quran/index.json'
import juzData from '@/content/quran/juz.json'

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d])

const surahName = (lang: string, n: number) =>
  lang === 'ar' ? indexData[n - 1].nameAr.replace(/^سُورَةُ\s*/, '') : indexData[n - 1].nameFr
const digits = (lang: string, n: number) => (lang === 'ar' ? toArabicDigits(n) : String(n))

/** « Al Baqarah 142 – 252 » ou « Al Baqarah 253 – Âl ʿImrân 92 ». */
function passage(lang: string, j: (typeof juzData)[number]) {
  const end = j.startSurah === j.endSurah ? '' : `${surahName(lang, j.endSurah)} `
  return `${surahName(lang, j.startSurah)} ${digits(lang, j.startVerse)} – ${end}${digits(lang, j.endVerse)}`
}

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
    <ol className="mt-5 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
      {juzData.map((j) => (
        <li key={j.juz} className="border-b border-line/70">
          <Link href={localePath(lang, `islam/coran/juz/${j.juz}`)} className="group flex h-full min-h-18 items-center gap-3 py-3">
            <span className="relative grid size-10 shrink-0 place-items-center rounded-full border border-forest-700/30 text-sm font-semibold tabular-nums text-forest-800">
              {digits(lang, j.juz)}
              {badge(j.juz)}
            </span>
            <span className="min-w-0 flex-1">
              <span lang="ar" dir="rtl" className={`block ${lang === 'ar' ? 'text-right' : 'text-left'} font-arabic text-lg leading-snug text-ink group-hover:text-forest-700`}>
                {j.nameAr}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted">{passage(lang, j)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
