'use client'

import { useSyncExternalStore } from 'react'
import { isPlayingVerse, subscribeAudio, toggleVerse } from '@/lib/hifz/audio'

/** Bouton d'écoute d'un verset — pastille discrète, état partagé avec le lecteur singleton. */
export function ListenButton({ url, label }: { url: string; label: string }) {
  const playing = useSyncExternalStore(subscribeAudio, () => isPlayingVerse(url), () => false)

  return (
    <button
      type="button"
      onClick={() => toggleVerse(url)}
      aria-label={label}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
        playing ? 'border-ochre bg-ochre-soft text-ochre' : 'border-forest-700/50 text-forest-800 hover:bg-forest-50'
      }`}
    >
      {playing ? (
        <span className="flex items-end gap-[3px]" aria-hidden>
          <span className="h-3 w-[3px] animate-pulse rounded-full bg-ochre" />
          <span className="h-4 w-[3px] animate-pulse rounded-full bg-ochre [animation-delay:150ms]" />
          <span className="h-2.5 w-[3px] animate-pulse rounded-full bg-ochre [animation-delay:300ms]" />
        </span>
      ) : (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9.4 9.4 0 0 1 0 13" />
        </svg>
      )}
      {label}
    </button>
  )
}
