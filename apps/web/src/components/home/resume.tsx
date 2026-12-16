'use client'

import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Locale } from '@/i18n/config'
import { hifzStore } from '@/lib/hifz/db'
import type { Plan } from '@/lib/hifz/types'
import { readingSnapshot, readingServerSnapshot, subscribeReading } from '@/lib/quran/reading-progress'
import { workReadingSnapshot } from '@/lib/works/progress'
import { localePath } from '@/lib/paths'
import { BookIcon, LibraryIcon, QuranIcon } from '../icons'

const labels = {
  fr: ['Reprendre', 'Coran', 'verset', 'page', 'Mémorisation'],
  ar: ['متابعة', 'القرآن', 'الآية', 'صفحة', 'الحفظ'],
  en: ['Continue', 'Quran', 'verse', 'page', 'Memorization'],
}

type Book = { slug: string; title: string }

export function Resume({ locale, books, names }: { locale: Locale; books: Book[]; names: string[] }) {
  const { bookmark } = useSyncExternalStore(subscribeReading, readingSnapshot, readingServerSnapshot)
  const [plan, setPlan] = useState<Plan>()
  const [resume, quran, verse, page, learn] = labels[locale]
  const number = new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : locale)
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false)
  const rows = books.map(({ slug, title }) => {
    const { position, positionTs } = workReadingSnapshot(slug)
    return { title, detail: `${locale === 'ar' ? page : 'p.'} ${number.format(position ?? 0)}`, path: `bibliotheque/ouvrages/${slug}/${position}`, time: positionTs, icon: LibraryIcon }
  })
  useEffect(() => {
    let active = true
    hifzStore.plans().then((plans) => {
      if (active) setPlan(plans.filter((p) => p.kind === 'quran').sort((a, b) => b.touchedAt - a.touchedAt)[0])
    }).catch(() => {})
    return () => { active = false }
  }, [])
  if (bookmark) {
    const { kind, surah, verse: n, id, ts } = bookmark
    rows.push({
      title: quran, detail: `${names[surah - 1]} · ${locale === 'ar' ? verse : 'v.'} ${number.format(n)}`, time: ts, icon: QuranIcon,
      path: kind === 'juz' ? `islam/coran/juz/${id}?passage=${n}-${n}#s${surah}v${n}` : `islam/coran/${id}?passage=${n}-${n}#v${n}`,
    })
  }
  if (plan) rows.push({ title: learn, detail: names[plan.ref - 1], time: plan.touchedAt, path: `memorisation?surah=${plan.ref}`, icon: BookIcon })
  const recent = rows.filter((row) => row.time > 0).sort((a, b) => b.time - a.time).slice(0, 3)
  if (!hydrated || !recent.length) return null
  return (
    <section aria-label={resume} className="mb-3 border-b border-line/70 pb-3">
      <h2 className="mb-1.5 text-[0.68rem] font-semibold uppercase tracking-wide text-forest-800 rtl:tracking-normal">{resume}</h2>
      <div className="flex items-center gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {recent.map(({ path, title, detail, icon: Icon }, index) => (
          <Link key={path} href={localePath(locale, path)} prefetch={false}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-medium text-forest-800 transition-colors hover:border-ochre ${
              index === 0 ? 'border-forest-200 bg-forest-50/80' : 'border-line/70 bg-paper'
            }`}>
            <Icon className="size-4 shrink-0" />
            <span className="max-w-36 truncate">{title} · {detail}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
