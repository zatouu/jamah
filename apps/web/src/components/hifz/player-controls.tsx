'use client'

import { useSyncExternalStore } from 'react'
import { RECITERS, cycleRate, getRate, isLooping, pauseVerse, playQueue, queueState, resumePlayback, subscribeAudio, toggleLoop, type AudioMode, type ReciterId } from '@/lib/hifz/audio'

/** Icône de boucle — deux flèches en cercle. */
function LoopIcon({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
    </svg>
  )
}

/** Bascule de la répétition en boucle — verset isolé ou file entière. */
export function LoopToggle({ label }: { label: string }) {
  const looping = useSyncExternalStore(subscribeAudio, isLooping, () => false)
  return (
    <button
      type="button"
      onClick={toggleLoop}
      aria-label={label}
      aria-pressed={looping}
      title={label}
      className={`grid size-9 place-items-center rounded-full border transition-colors ${
        looping ? 'border-ochre bg-ochre-soft text-ochre' : 'border-line text-muted hover:border-forest-600 hover:text-forest-800'
      }`}
    >
      <LoopIcon />
    </button>
  )
}

/** Vitesse de lecture — un tap fait défiler 1× → 1,25× → 1,5× → 0,75×. */
export function RateCycler({ label }: { label: string }) {
  const rate = useSyncExternalStore(subscribeAudio, getRate, () => 1)
  return (
    <button
      type="button"
      onClick={cycleRate}
      aria-label={`${label} ${rate}×`}
      title={label}
      className="grid h-9 min-w-12 place-items-center rounded-full border border-line px-2 text-xs font-semibold tabular-nums text-muted transition-colors hover:border-forest-600 hover:text-forest-800"
    >
      {rate}×
    </button>
  )
}

/**
 * Écoute continue d'une suite de versets — sourate entière ou chaîne mémorisée.
 * Affiche la progression « 3/7 » pendant la lecture ; le tap bascule lecture/pause.
 */
export function ListenQueueButton({ urls, label, continueBeyond = false }: { urls: string[]; label: string; continueBeyond?: boolean }) {
  const state = useSyncExternalStore(subscribeAudio, queueState, queueState)
  const mine = state.active && state.url !== null && urls.includes(state.url)
  const playing = mine && state.playing

  return (
    <button
      type="button"
      onClick={() => {
        if (playing) pauseVerse()
        else if (mine) resumePlayback()
        else playQueue(urls, 0, continueBeyond)
      }}
      aria-label={label}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
        mine ? 'border-ochre bg-ochre-soft text-ochre' : 'border-forest-700/50 text-forest-800 hover:bg-forest-50'
      }`}
    >
      {playing ? (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <rect x="5" y="4" width="5" height="16" rx="1" />
          <rect x="14" y="4" width="5" height="16" rx="1" />
        </svg>
      ) : (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M7 4.5v15a1 1 0 0 0 1.54.84l12-7.5a1 1 0 0 0 0-1.68l-12-7.5A1 1 0 0 0 7 4.5Z" />
        </svg>
      )}
      {mine ? `${state.index + 1}/${state.length}` : label}
    </button>
  )
}

/**
 * Langue d'écoute : arabe seul, français seul (lecture Youssouf Leclerc de la
 * traduction affichée), ou chaque verset en arabe puis en français — trois options
 * exclusives, la préférence est persistée par la liseuse.
 */
export function ModeSelect({ label, options, mode, onChange }: {
  label: string
  options: Record<AudioMode, string>
  mode: AudioMode
  onChange: (mode: AudioMode) => void
}) {
  return (
    <div role="group" aria-label={label} title={label} className="inline-flex overflow-hidden rounded-full border border-line">
      {(['ar', 'fr', 'arfr'] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          aria-pressed={mode === m}
          className={`h-9 px-2.5 text-xs font-medium transition-colors ${
            mode === m ? 'bg-forest-700 text-ivory' : 'bg-paper text-muted hover:text-forest-800'
          }`}
        >
          {options[m]}
        </button>
      ))}
    </div>
  )
}

/** Choix du recitateur — la preference est partagee entre lecture et memorisation. */
export function ReciterSelect({ label, reciter, onChange }: { label: string; reciter: ReciterId; onChange: (id: ReciterId) => void }) {
  return (
    <select
      value={reciter}
      onChange={(e) => onChange(e.target.value as ReciterId)}
      aria-label={label}
      title={label}
      className="h-9 max-w-36 truncate rounded-full border border-line bg-paper px-2 text-xs text-ink transition-colors hover:border-forest-600 sm:max-w-48"
    >
      {RECITERS.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </select>
  )
}
