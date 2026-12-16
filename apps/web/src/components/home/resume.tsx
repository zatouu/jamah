'use client'

import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Locale } from '@/i18n/config'
import { hifzStore } from '@/lib/hifz/db'
import type { Plan } from '@/lib/hifz/types'
import { readingSnapshot, readingServerSnapshot, subscribeReading } from '@/lib/quran/reading-progress'
import { workReadingSnapshot } from '@/lib/works/progress'
import { localePath } from '@/lib/paths'
import { ArrowIcon, BookIcon, LibraryIcon, QuranIcon } from '../icons'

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
    return { title, detail: `${page} ${number.format(position ?? 0)}`, path: `bibliotheque/ouvrages/${slug}/${position}`, time: positionTs, icon: LibraryIcon }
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
      title: quran, detail: `${names[surah - 1]} · ${verse} ${number.format(n)}`, time: ts, icon: QuranIcon,
      path: kind === 'juz' ? `islam/coran/juz/${id}#s${surah}v${n}` : `islam/coran/${id}#v${n}`,
    })
  }
  if (plan) rows.push({ title: learn, detail: names[plan.ref - 1], time: plan.touchedAt, path: `memorisation?surah=${plan.ref}`, icon: BookIcon })
  const recent = rows.filter((row) => row.time > 0).sort((a, b) => b.time - a.time).slice(0, 3)
  if (!hydrated || !recent.length) return null
  return (
    <section className="container-page pt-4">
      <h2 className="mb-2 text-sm font-semibold text-forest-800">{resume}</h2>
      <div className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
        {recent.map(({ path, title, detail, icon: Icon }) => (
          <Link key={path} href={localePath(locale, path)} prefetch={false}
            className="flex items-center gap-3 rounded-2xl border border-forest-100 bg-paper px-4 py-3 text-forest-800 hover:border-ochre">
            <Icon className="size-6 shrink-0" />
            <span className="text-sm font-semibold">{title}<span className="block text-xs font-normal text-muted">{detail}</span></span>
            <ArrowIcon className="ms-auto size-4 shrink-0 text-ochre" />
          </Link>
        ))}
      </div>
    </section>
  )
}
