'use client'

// Compléments clients de la page d'accueil d'un ouvrage : bouton de reprise,
// avancement et liste des marque-pages. Tout est lu depuis le magasin local.

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { workReadingSnapshot, workReadingServerSnapshot, subscribeWorkReading } from '@/lib/works/progress'

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export type WorkIndexLabels = {
  resume: string
  page: string
  bookmarks: string
  noBookmarks: string
  seenCount: string
}

export function WorkIndexExtras({
  work,
  workUrl,
  total,
  lang,
  labels,
}: {
  work: string
  workUrl: string
  total: number
  lang: string
  labels: WorkIndexLabels
}) {
  const state = useSyncExternalStore(
    (cb) => subscribeWorkReading(work, cb),
    () => workReadingSnapshot(work),
    workReadingServerSnapshot,
  )

  const seenPct = Math.round((state.seen.length / total) * 100)

  return (
    <div className="mt-6 space-y-4">
      {state.position != null && (
        <div className="rounded-panel border border-forest-600/30 bg-forest-600/5 p-4">
          <Link
            href={`${workUrl}/${state.position}`}
            className="inline-flex items-center gap-2 rounded-full bg-forest-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest-800"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden="true">
              <path d="M5 4h4v16H5zM15 4h4v16h-4z" strokeLinejoin="round" />
            </svg>
            {labels.resume} — {labels.page} {digits(lang, state.position)}
          </Link>
          {state.seen.length > 1 && (
            <p className="mt-2 text-xs text-muted">
              {digits(lang, state.seen.length)}/{digits(lang, total)} {labels.seenCount} — {digits(lang, seenPct)}%
            </p>
          )}
        </div>
      )}

      {state.bookmarks.length > 0 && (
        <div>
          <p className="text-sm font-semibold text-ink">{labels.bookmarks}</p>
          <ol className="mt-2 flex flex-wrap gap-1.5">
            {state.bookmarks.map((b) => (
              <li key={b.page}>
                <Link
                  href={`${workUrl}/${b.page}`}
                  className="inline-flex items-center gap-1 rounded-full border border-ochre/60 bg-ochre-soft/40 px-3 py-1 text-xs font-medium text-ochre-deep transition-colors hover:border-ochre"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="size-3" aria-hidden="true">
                    <path d="M6 3h12v18l-6-4-6 4V3Z" />
                  </svg>
                  {labels.page} {digits(lang, b.page)}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
