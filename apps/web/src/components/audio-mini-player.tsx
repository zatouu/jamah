'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { LoopToggle, RateCycler } from '@/components/hifz/player-controls'
import {
  globalAyahFromUrl,
  pauseVerse,
  queueState,
  resumePlayback,
  skipInQueue,
  skipSurah,
  stopPlayback,
  subscribeAudio,
  verseForGlobalAyah,
} from '@/lib/hifz/audio'
import type { HifzLabels } from '@/lib/hifz/labels'
import indexData from '@/content/quran/index.json'
import { localePath } from '@/lib/paths'

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 4.5v15a1 1 0 0 0 1.54.84l12-7.5a1 1 0 0 0 0-1.68l-12-7.5A1 1 0 0 0 7 4.5Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="5" y="4" width="5" height="16" rx="1" />
      <rect x="14" y="4" width="5" height="16" rx="1" />
    </svg>
  )
}

function SkipIcon({ forward }: { forward?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={forward ? '' : 'rotate-180 rtl:rotate-0'} aria-hidden>
      <path d="m5 4 10 8-10 8V4Z" fill="currentColor" stroke="none" />
      <path d="M19 5v14" />
    </svg>
  )
}

/**
 * Lecteur flottant — l'écoute continue en tâche de fond pendant la navigation.
 * La pilule reste discrète en bas d'écran ; un tap sur le chevron dévoile
 * boucle, vitesse et fermeture. Masquée sur les pages de mémorisation,
 * qui ont leurs propres contrôles.
 */
export function AudioMiniPlayer({ labels, locale }: { labels: HifzLabels; locale: string }) {
  const state = useSyncExternalStore(subscribeAudio, queueState, queueState)
  const [expanded, setExpanded] = useState(false)
  const pathname = usePathname() ?? ''

  // simple tap = verset voisin ; double-tap (moins de 280 ms) = sourate voisine.
  // Le delai du simple tap est imperceptible a l'echelle d'une recitation, et la
  // discrimination se fait sur les clics — double-tap tactile compris.
  const skipTimer = useRef<{ direction: 1 | -1; id: ReturnType<typeof setTimeout> } | null>(null)
  useEffect(
    () => () => {
      if (skipTimer.current) clearTimeout(skipTimer.current.id)
    },
    []
  )
  const onSkip = (direction: 1 | -1) => {
    if (!state.continuation) {
      skipInQueue(direction)
      return
    }
    const pending = skipTimer.current
    skipTimer.current = null
    if (pending) {
      clearTimeout(pending.id)
      if (pending.direction === direction) {
        skipSurah(direction)
        return
      }
      skipInQueue(pending.direction)
    }
    const id = setTimeout(() => {
      skipTimer.current = null
      skipInQueue(direction)
    }, 280)
    skipTimer.current = { direction, id }
  }

  if (!state.current || pathname.includes('/memorisation')) return null

  const global = globalAyahFromUrl(state.current)
  const info = global ? verseForGlobalAyah(indexData, global) : null
  const meta = info ? indexData.find((s) => s.surah === info.surah) : null
  const surahName = locale === 'ar' ? meta?.nameAr : meta?.nameFr
  const title = info && surahName ? `${surahName} · ${info.verse}` : ''

  const skipBtn = (direction: 1 | -1, label: string) => {
    // en lecture continue, la file est ouverte aux deux bouts — sauf aux bornes du Coran
    const atQuranEdge = direction === 1 ? info?.surah === 114 : info?.surah === 1
    const disabled =
      !state.active ||
      (direction === 1 ? state.index >= state.length - 1 : state.index <= 0) &&
        (!state.continuation || atQuranEdge)
    return (
      <button
        type="button"
        onClick={() => onSkip(direction)}
        disabled={disabled}
        aria-label={label}
        title={`${label} — ${labels.skipSurahHint}`}
        className="grid size-8 place-items-center rounded-full text-ivory/85 transition-colors hover:bg-ivory/10 disabled:opacity-30"
      >
        <SkipIcon forward={direction === 1} />
      </button>
    )
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4" style={{ bottom: 'max(calc(var(--tabs) + 0.9rem), env(safe-area-inset-bottom))' }}>
      <div className="pointer-events-auto rounded-2xl bg-forest-900/95 text-ivory shadow-[0_10px_30px_-8px_rgb(10_42_32/0.5)] ring-1 ring-ivory/10 backdrop-blur-md">
        <div className="flex items-center gap-1 py-1.5 pe-2 ps-1.5">
          {state.active && skipBtn(-1, labels.prevVerse)}
          <button
            type="button"
            onClick={() => (state.playing ? pauseVerse() : resumePlayback())}
            aria-label={state.playing ? labels.pause : labels.play}
            className="grid size-9 place-items-center rounded-full bg-ivory text-forest-900 shadow-sm transition-transform active:scale-95"
          >
            {state.playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          {state.active && skipBtn(1, labels.nextVerse)}
          {info ? (
            <Link
              href={`${localePath(locale as 'fr', `islam/coran/${info.surah}`)}#v${info.verse}`}
              className="mx-1.5 max-w-40 truncate rounded-md px-1 py-0.5 text-xs font-medium transition-colors hover:bg-ivory/10 hover:text-ochre-soft sm:max-w-56 sm:text-[0.8rem]"
              lang={locale === 'ar' ? 'ar' : undefined}
            >
              {title}
              {state.active && state.length > 0 && <span className="text-ivory/60"> · {state.index + 1}/{state.length}</span>}
            </Link>
          ) : (
            <span className="mx-1.5 max-w-40 truncate text-xs font-medium sm:max-w-56 sm:text-[0.8rem]">
              {title}
            </span>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? labels.playerLess : labels.playerMore}
            aria-expanded={expanded}
            className="grid size-8 place-items-center rounded-full text-ivory/70 transition-colors hover:bg-ivory/10"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden>
              <path d="m6 15 6-6 6 6" />
            </svg>
          </button>
        </div>
        {expanded && (
          <div className="flex items-center justify-center gap-2 border-t border-ivory/10 px-3 py-2">
            <LoopToggle label={labels.loop} />
            <RateCycler label={labels.speed} />
            <button
              type="button"
              onClick={() => {
                stopPlayback()
                setExpanded(false)
              }}
              aria-label={labels.playerClose}
              className="grid size-9 place-items-center rounded-full border border-ivory/20 text-ivory/70 transition-colors hover:bg-ivory/10 hover:text-ivory"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
