'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { JuzGrid } from '@/components/juz-grid'
import { localePath } from '@/lib/paths'

export type SurahEntry = { surah: number; name: string; nameAr: string; meaning?: string; details: string }

const LABELS = {
  fr: { surahs: 'Sourates', juz: 'Juz', view: 'Parcourir le Coran', search: 'Nom ou numéro de sourate', none: 'Aucune sourate ne correspond.' },
  ar: { surahs: 'السور', juz: 'الأجزاء', view: 'تصفح القرآن', search: 'اسم السورة أو رقمها', none: 'لا توجد سورة مطابقة.' },
  en: { surahs: 'Surahs', juz: 'Juz', view: 'Browse the Quran', search: 'Surah name or number', none: 'No matching surah.' },
}

/** Recherche tolérante : sans accents, apostrophes ni signes de vocalisation. */
const fold = (text: string) =>
  text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').replace(/ٱ/g, 'ا').toLowerCase()

export function QuranIndex({ lang, surahs }: { lang: 'fr' | 'ar' | 'en'; surahs: SurahEntry[] }) {
  const l = LABELS[lang] ?? LABELS.fr
  const [view, setView] = useState<'surahs' | 'juz'>('surahs')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const follow = () => {
      if (window.location.hash === '#ajza') setView('juz')
    }
    follow()
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])

  const wanted = fold(query)
  const matches = (s: SurahEntry) =>
    !wanted || (/^\d+$/.test(wanted) ? String(s.surah).startsWith(wanted) : fold(`${s.name} ${s.meaning ?? ''} ${s.nameAr}`).includes(wanted))
  const visible = surahs.filter(matches)

  const tab = (id: 'surahs' | 'juz', label: string, count: number) => (
    <button
      type="button"
      aria-pressed={view === id}
      onClick={() => setView(id)}
      className={`min-h-11 flex-1 rounded-full px-5 text-sm font-semibold transition-colors ${
        view === id ? 'bg-forest-800 text-ivory' : 'text-ink/70 hover:text-forest-800'
      }`}
    >
      {label} <span className="font-normal opacity-75">{count.toLocaleString(lang === 'ar' ? 'ar-EG' : lang)}</span>
    </button>
  )

  return (
    <section id="ajza" className="mt-8 scroll-mt-24">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label={l.view} className="flex rounded-full border border-line bg-paper p-1 sm:w-72">
          {tab('surahs', l.surahs, 114)}
          {tab('juz', l.juz, 30)}
        </div>
        {view === 'surahs' && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={l.search}
            aria-label={l.search}
            className="h-12 w-full rounded-full border border-line bg-paper px-5 text-base text-ink placeholder:text-muted sm:w-72"
          />
        )}
      </div>

      <div hidden={view !== 'juz'}>
        <JuzGrid lang={lang} />
      </div>

      <div hidden={view !== 'surahs'}>
        {visible.length === 0 && <p className="mt-8 text-center text-sm text-muted">{l.none}</p>}
        <ol className="mt-5 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((s) => (
            <li key={s.surah} className="border-b border-line/70">
              <Link href={localePath(lang, `islam/coran/${s.surah}`)} className="group flex h-full min-h-18 items-center gap-3 py-3">
                <span className="w-8 shrink-0 text-center text-sm font-semibold tabular-nums text-ochre">{s.surah}</span>
                {lang === 'ar' ? (
                  <span className="min-w-0 flex-1">
                    <span className="block font-arabic text-xl text-ink group-hover:text-forest-700">{s.nameAr}</span>
                    <span className="block text-xs text-muted">{s.details}</span>
                  </span>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink group-hover:text-forest-700">{s.name}</span>
                      <span className="block text-xs leading-relaxed text-muted">
                        {s.meaning ? `${s.meaning} · ` : ''}
                        {s.details}
                      </span>
                    </span>
                    <span lang="ar" dir="rtl" className="shrink-0 font-arabic text-xl text-forest-900">
                      {s.nameAr}
                    </span>
                  </>
                )}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
