'use client'

// Liseuse d'ouvrage — disposition type « cours » : sommaire latéral persistant sur
// desktop, tiroir sur mobile, progression, position de reprise enregistrée automatiquement,
// marque-pages. Générique : tout ouvrage du registre `src/content/works.ts`.

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import Link from 'next/link'
import {
  workReadingSnapshot,
  workReadingServerSnapshot,
  subscribeWorkReading,
  markWorkPage,
  toggleWorkBookmark,
} from '@/lib/works/progress'
import type { WorkIndexEntry } from '@/content/works'
import { useWorkSettings } from './work-settings'

export type ReaderLabels = {
  sections: string
  close: string
  openToc: string
  bookmarkAdd: string
  bookmarkRemove: string
  progressOf: string
  page: string
  prev: string
  next: string
  backToWork: string
  arabic: string
  french: string
  transliteration: string
  translitNote: string
  ocrNote: string
  alignmentNote: string
}

type Section = { title: string; entries: WorkIndexEntry[] }

function groupSections(entries: WorkIndexEntry[]): Section[] {
  const out: Section[] = []
  for (const e of entries) {
    const last = out[out.length - 1]
    if (last && last.title === e.section) last.entries.push(e)
    else out.push({ title: e.section || '—', entries: [e] })
  }
  return out
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

function TocList({
  sections,
  workUrl,
  current,
  seen,
  lang,
  onNavigate,
}: {
  sections: Section[]
  workUrl: string
  current: number
  seen: number[]
  lang: string
  onNavigate?: () => void
}) {
  return (
    <nav aria-label={{ fr: 'Sommaire', ar: 'الفهرس', en: 'Contents' }[lang]} className="space-y-5">
      {sections.map((sec) => (
        <div key={sec.title}>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{sec.title}</p>
          <ol className="mt-2 flex flex-wrap gap-1">
            {sec.entries.map((e) => {
              const isCurrent = e.page === current
              const isSeen = seen.includes(e.page)
              return (
                <li key={e.page}>
                  <Link
                    prefetch={false}
                    href={`${workUrl}/${e.page}`}
                    onClick={onNavigate}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`inline-grid min-h-11 min-w-11 place-items-center rounded-md border px-1.5 py-1 text-sm tabular-nums transition-colors lg:min-h-8 lg:min-w-9 ${
                      isCurrent
                        ? 'border-forest-700 bg-forest-700 font-semibold text-white'
                        : isSeen
                          ? 'border-forest-600/40 bg-forest-600/10 text-forest-800 hover:border-forest-600'
                          : 'border-line/60 bg-paper/60 text-ink/70 hover:border-forest-600 hover:text-forest-800'
                    }`}
                  >
                    {digits(lang, e.page)}
                  </Link>
                </li>
              )
            })}
          </ol>
        </div>
      ))}
    </nav>
  )
}

export function WorkReaderShell({
  work,
  workUrl,
  page,
  total,
  indexEntries,
  lang,
  labels,
  children,
}: {
  work: string
  workUrl: string
  page: number
  total: number
  indexEntries: WorkIndexEntry[]
  lang: string
  labels: ReaderLabels
  children: React.ReactNode
}) {
  const state = useSyncExternalStore(
    (cb) => subscribeWorkReading(work, cb),
    () => workReadingSnapshot(work),
    workReadingServerSnapshot,
  )
  const drawer = useRef<HTMLDialogElement>(null)
  const hasArabic = !!indexEntries.find((entry) => entry.page === page)?.hasAr
  const { prefs, controls } = useWorkSettings(lang, hasArabic)

  useEffect(() => {
    markWorkPage(work, page)
  }, [work, page])

  const sections = useMemo(() => groupSections(indexEntries), [indexEntries])
  const bookmarked = state.bookmarks.some((b) => b.page === page)
  const seen = state.seen
  const pct = Math.round((seen.length / total) * 100)
  const opened = { fr: 'pages ouvertes', ar: 'صفحات مفتوحة', en: 'pages opened' }[lang]

  return (
    <div className="container-page work-reader pb-16" data-theme={prefs.theme} data-focus={prefs.focus}
      data-language={hasArabic ? prefs.language : 'fr'} data-font={prefs.font} data-latin={prefs.latin}
      style={{ '--ar-size': `${prefs.arabic}px`, '--fr-size': `${prefs.french}px`, '--leading-text': prefs.spacing } as React.CSSProperties}>
      {/* barre de progression */}
      <div className="sticky top-16 z-10 -mx-4 bg-paper/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2 text-xs text-muted">
          <button
            type="button"
            data-toc
            onClick={() => {
              drawer.current?.showModal()
              drawer.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-3 py-1 font-medium text-ink/80 lg:hidden"
            aria-label={labels.openToc}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-3.5" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
            </svg>
            {labels.sections}
          </button>
          <span className="flex-1 text-center tabular-nums lg:text-start">
            <span className="max-sm:sr-only">{labels.page} </span>{digits(lang, page)}/{digits(lang, total)}
            <span className="hidden sm:inline"> · {digits(lang, seen.length)} {opened}</span>
          </span>
          {controls}
          <button
            type="button"
            onClick={() => toggleWorkBookmark(work, page)}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? labels.bookmarkRemove : labels.bookmarkAdd}
            className={`ms-auto inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border px-3 py-1 font-medium transition-colors ${
              bookmarked
                ? 'border-ochre bg-ochre/20 text-ochre-deep'
                : 'border-line text-ink/70 hover:border-ochre hover:text-ochre-deep'
            }`}
          >
            <svg viewBox="0 0 24 24" fill={bookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" className="size-3.5" aria-hidden="true">
              <path d="M6 3h12v18l-6-4-6 4V3Z" strokeLinejoin="round" />
            </svg>
            <span className="hidden sm:inline">{bookmarked ? labels.bookmarkRemove : labels.bookmarkAdd}</span>
          </button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-line/50" role="progressbar" aria-label={opened} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-forest-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mt-4 gap-8 lg:flex">
        {/* sommaire desktop */}
        <aside className="sticky top-36 hidden max-h-[calc(100dvh-10rem-var(--tabs))] w-60 shrink-0 overflow-y-auto pe-2 lg:block">
          <TocList sections={sections} workUrl={workUrl} current={page} seen={seen} lang={lang} />
        </aside>

        {/* tiroir mobile */}
        <dialog ref={drawer} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent backdrop:bg-ink/40" aria-label={labels.sections}
          onClick={(event) => { if (event.target === event.currentTarget) drawer.current?.close() }}>
            <div className="h-full w-80 max-w-[90vw] overflow-y-auto overscroll-contain bg-paper px-5 pb-8 shadow-xl">
              <div className="sticky top-0 mb-4 flex items-center justify-between bg-paper py-2">
                <p className="font-serif font-semibold text-ink">{labels.sections}</p>
                <button type="button" onClick={() => drawer.current?.close()} className="size-11 rounded-full border border-line text-muted" aria-label={labels.close}>
                  ✕
                </button>
              </div>
              <TocList sections={sections} workUrl={workUrl} current={page} seen={seen} lang={lang} onNavigate={() => drawer.current?.close()} />
            </div>
        </dialog>

        {/* panneau de lecture */}
        <div className="work-text min-w-0 max-w-3xl flex-1">{children}</div>
      </div>
    </div>
  )
}
