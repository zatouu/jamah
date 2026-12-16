'use client'

// Statut de lecture du Coran sur la page d'index : « Reprendre la lecture » là où
// on s'est arrêté (marque-page automatique au défilement) et avancement de la khatma
// en hizbs — un juz est lu quand ses deux hizbs le sont. Tout est local à l'appareil :
// le rendu serveur est vide, l'état n'apparaît qu'après hydratation.

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { localePath } from '@/lib/paths'
import { juzDoneCount, readingServerSnapshot, readingSnapshot, subscribeReading } from '@/lib/quran/reading-progress'
import indexData from '@/content/quran/index.json'

const LABELS = {
  fr: {
    title: 'Votre lecture',
    resume: 'Reprendre',
    surahWord: 'sourate',
    verseWord: 'verset',
    juzWord: 'Juz',
    ofJuz: 'ajza lus',
    ofHizb: 'ahzaab lus',
  },
  ar: {
    title: 'قراءتك',
    resume: 'متابعة',
    surahWord: 'سورة',
    verseWord: 'آية',
    juzWord: 'الجزء',
    ofJuz: 'جزءاً مقروءاً',
    ofHizb: 'حزباً مقروءاً',
  },
  en: {
    title: 'Your reading',
    resume: 'Resume',
    surahWord: 'surah',
    verseWord: 'verse',
    juzWord: 'Juz',
    ofJuz: 'ajza read',
    ofHizb: 'ahzaab read',
  },
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export function QuranReadingStatus({ lang }: { lang: 'fr' | 'ar' | 'en' }) {
  const state = useSyncExternalStore(subscribeReading, readingSnapshot, readingServerSnapshot)
  const l = LABELS[lang] ?? LABELS.fr
  const juzCount = juzDoneCount(state)
  const hizbCount = state.hizbDone.length
  if (!state.bookmark && hizbCount === 0) return null

  const bookmark = state.bookmark
  const surahName = bookmark ? indexData[bookmark.surah - 1]?.nameFr : null
  const href = bookmark
    ? bookmark.kind === 'juz'
      ? `${localePath(lang, `islam/coran/juz/${bookmark.id}`)}?passage=${bookmark.verse}-${bookmark.verse}#s${bookmark.surah}v${bookmark.verse}`
      : `${localePath(lang, `islam/coran/${bookmark.id}`)}?passage=${bookmark.verse}-${bookmark.verse}#v${bookmark.verse}`
    : null

  return (
    <section aria-label={l.title} className="mt-8 rounded-panel border border-forest-700/20 bg-forest-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {bookmark && href ? (
          <Link
            href={href}
            className="group flex items-center gap-2.5 rounded-full border border-forest-700 bg-forest-800 py-2 pe-5 ps-3 text-sm font-medium text-ivory transition-colors hover:bg-forest-700"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
              <path d="M12 6v6l4 2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="9" />
            </svg>
            <span>
              {l.resume} — {bookmark.kind === 'juz' ? `${l.juzWord} ${digits(lang, bookmark.id)} · ` : ''}
              {surahName}, {l.verseWord} {digits(lang, bookmark.verse)}
            </span>
          </Link>
        ) : (
          <span />
        )}
        <div className="min-w-44 flex-1 sm:max-w-64">
          <div className="flex items-baseline justify-between text-xs text-ink/70">
            <span>
              {digits(lang, juzCount)}/30 {l.ofJuz}
            </span>
            <span className="text-muted">
              {digits(lang, hizbCount)}/60 {l.ofHizb}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-forest-800/10" role="progressbar" aria-valuenow={hizbCount} aria-valuemin={0} aria-valuemax={60}>
            <div className="h-full rounded-full bg-forest-700 transition-all duration-500" style={{ width: `${(hizbCount / 60) * 100}%` }} />
          </div>
        </div>
      </div>
    </section>
  )
}
