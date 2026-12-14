'use client'

// Marquage de lecture d'un juz : deux puces, une par hizb — on coche au fil de
// sa lecture (le rythme du Ramadan est souvent le demi-juz). Le juz est compté
// comme lu quand ses deux hizbs le sont. Local à l'appareil, pas de compte.

import { useSyncExternalStore } from 'react'
import { hizbsOfJuz } from '@/lib/quran/hizb'
import { isHizbDone, readingServerSnapshot, readingSnapshot, subscribeReading, toggleHizb } from '@/lib/quran/reading-progress'

const LABELS = {
  fr: { hizb: 'Hizb', read: 'lu', markRead: 'marquer comme lu', markUnread: 'retirer le marquage', done: 'Juz terminé' },
  ar: { hizb: 'الحزب', read: 'مقروء', markRead: 'وضع علامة مقروء', markUnread: 'إزالة العلامة', done: 'تم الجزء' },
  en: { hizb: 'Hizb', read: 'read', markRead: 'mark as read', markUnread: 'unmark', done: 'Juz completed' },
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export function JuzCompletion({ juz, lang }: { juz: number; lang: 'fr' | 'ar' | 'en' }) {
  const state = useSyncExternalStore(subscribeReading, readingSnapshot, readingServerSnapshot)
  const l = LABELS[lang] ?? LABELS.fr
  const [h1, h2] = hizbsOfJuz(juz)
  const bothDone = isHizbDone(state, h1.hizb) && isHizbDone(state, h2.hizb)

  const chip = (hizb: number) => {
    const done = isHizbDone(state, hizb)
    return (
      <button
        key={hizb}
        type="button"
        aria-pressed={done}
        title={done ? l.markUnread : l.markRead}
        onClick={() => toggleHizb(hizb)}
        className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
          done
            ? 'border-forest-700 bg-forest-800 text-ivory hover:bg-forest-700'
            : 'border-line bg-paper/70 text-ink/70 hover:border-forest-600 hover:text-ink'
        }`}
      >
        {done && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="size-3.5" aria-hidden="true">
            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {l.hizb} {digits(lang, hizb)}
        {done && <span className="opacity-80">· {l.read}</span>}
      </button>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {chip(h1.hizb)}
      {chip(h2.hizb)}
      {bothDone && (
        <span className="flex items-center gap-1 text-xs font-medium text-forest-700">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-4" aria-hidden="true">
            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="9.5" strokeWidth="1.6" />
          </svg>
          {l.done}
        </span>
      )}
    </div>
  )
}
