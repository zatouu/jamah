'use client'

import { useEffect, useMemo, useState } from 'react'
import type { HifzLabels } from '@/lib/hifz/labels'
import type { Entry, Plan, Segment } from '@/lib/hifz/types'
import { entryKey, hifzStore } from '@/lib/hifz/db'
import { gradeStep, nextReview, statusFor } from '@/lib/hifz/srs'
import { pauseVerse, playVerse, verseAudioUrl, type ReciterId } from '@/lib/hifz/audio'
import { ListenButton } from './listen-button'
import { ListenQueueButton, LoopToggle, RateCycler } from './player-controls'
import { MaskedTransliteration, MaskedTransliterationApprox, MaskedVerse, useVerseMask } from './verse-mask'

/**
 * Moteur de session — la boucle de mémorisation traditionnelle traduite à l'écran :
 * comprendre → répéter en regardant (le texte s'efface peu à peu) → réciter de mémoire
 * → enfiler la chaîne depuis le début. La répétition espacée planifie les révisions.
 */

type Phase = 'discover' | 'repeat' | 'test' | 'chain' | 'done'

const REPS_TARGET = 10

function maskRatio(rep: number): number {
  if (rep < 3) return 0
  if (rep < 6) return 0.35
  if (rep < 8) return 0.6
  return 0.8
}


/**
 * Couche arabe + translittération synchronisées pendant la répétition :
 * la translittération reste visible pour les parties non masquées — indispensable
 * pour les apprenants qui ne lisent pas l'arabe — et disparaît avec son mot arabe.
 */
function RepeatVerse({ verse, ratio, seed, arabicSize }: { verse: Segment; ratio: number; seed: string; arabicSize: string }) {
  const { wordCount, masked } = useVerseMask(verse.ar, ratio, seed)
  // alignement exact : la translittération mot à mot doit couvrir chaque mot arabe
  const aligned = verse.trw && verse.trw.length === wordCount
  return (
    <>
      <p className={`mt-6 max-w-2xl ${arabicSize}`}>
        <MaskedVerse text={verse.ar} ratio={ratio} seed={seed} className="text-ink" />
      </p>
      {verse.tr && (
        <p className="mt-4 max-w-xl text-base italic leading-relaxed text-muted">
          {aligned ? (
            <MaskedTransliteration words={verse.trw!} masked={masked} />
          ) : (
            <MaskedTransliterationApprox text={verse.tr} arabicWordCount={wordCount} masked={masked} />
          )}
        </p>
      )}
    </>
  )
}

export function HifzSession({
  segments,
  chain,
  plan,
  reciter,
  labels,
  onDone,
}: {
  /** versets à travailler dans cette session (nouveaux ou révisions) */
  segments: Segment[]
  /** chaîne complète à réciter en fin de session (du début jusqu'au dernier verset du jour) */
  chain: Segment[]
  plan: Plan
  reciter: ReciterId
  labels: HifzLabels
  onDone: () => void
}) {
  const reviewOf = (seg: { n: number }) => plan.position > seg.n
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>(() => (segments.length > 0 && reviewOf(segments[0]) ? 'test' : 'discover'))
  const [reps, setReps] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [chainMasked, setChainMasked] = useState(true)

  const chainUrls = useMemo(
    () => chain.filter((seg) => seg.audio).map((seg) => verseAudioUrl(reciter, seg.audio!)),
    [chain, reciter]
  )

  const verse = segments[index]
  const seed = useMemo(() => `${plan.kind}:${plan.ref}:${verse?.n}`, [plan, verse])
  const audioUrl = verse?.audio ? verseAudioUrl(reciter, verse.audio) : null

  // l'écoute est la moitié de l'apprentissage : le verset est joué à la découverte
  // et à la répétition ; le test se fait de mémoire, en silence (arrêt de l'écoute)
  useEffect(() => {
    if (!audioUrl) return
    if (phase === 'discover' || phase === 'repeat') playVerse(audioUrl)
    else pauseVerse()
  }, [phase, audioUrl])

  // silence en quittant la session
  useEffect(() => () => pauseVerse(), [])

  async function grade(gradeValue: 'known' | 'fragile') {
    const key = entryKey(plan.kind, plan.ref, verse.n)
    const existing = (await hifzStore.entriesFor(plan.kind, plan.ref)).find((e) => e.key === key)
    const step = gradeStep(existing?.step ?? 0, gradeValue)
    const entry: Entry = {
      key,
      kind: plan.kind,
      ref: plan.ref,
      n: verse.n,
      status: statusFor(step),
      step,
      due: nextReview(step),
      updatedAt: Date.now(),
    }
    await hifzStore.putEntry(entry)
    if (index + 1 < segments.length) {
      const next = segments[index + 1]
      setIndex(index + 1)
      setReps(0)
      setRevealed(false)
      setPhase(reviewOf(next) ? 'test' : 'discover')
    } else if (chain.length > 1) {
      setPhase('chain')
    } else {
      await finish()
    }
  }

  async function finish() {
    const advanced = Math.max(...segments.map((s) => s.n), plan.position - 1) + 1
    await hifzStore.putPlan({ ...plan, position: Math.min(advanced, plan.total + 1), touchedAt: Date.now() })
    setPhase('done')
  }

  function tapRecited() {
    if (reps + 1 >= REPS_TARGET) {
      setPhase('test')
      setRevealed(false)
    }
    setReps(reps + 1)
  }

  if (!verse && phase !== 'done' && phase !== 'chain') return null

  const arabicSize = 'font-quran text-[1.7rem] leading-[2.3] sm:text-4xl sm:leading-[2.2]'

  return (
    <div className="flex min-h-[70dvh] flex-col">
      {/* progression de session */}
      {phase !== 'done' && (
        <div className="flex items-center gap-3 text-xs text-muted">
          <span>
            {labels.verseWord} {index + 1}/{segments.length}
          </span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-line/50">
            <div className="h-full rounded-full bg-forest-700 transition-all" style={{ width: `${((index + 1) / segments.length) * 100}%` }} />
          </div>
          <button type="button" onClick={onDone} className="rounded-full border border-line px-3 py-1 text-muted transition-colors hover:text-ink">
            {labels.stop}
          </button>
        </div>
      )}

      {/* découverte */}
      {phase === 'discover' && verse && (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <p className="text-sm font-medium uppercase tracking-wide text-ochre">{labels.discover}</p>
          <p className={`mt-6 max-w-2xl ${arabicSize} text-ink`} lang="ar" dir="rtl">
            {verse.ar}
          </p>
          {verse.tr && <p className="mt-4 max-w-xl text-sm italic leading-relaxed text-muted">{verse.tr}</p>}
          <p className="mt-3 max-w-xl leading-relaxed text-ink/80">{verse.translation}</p>
          {audioUrl && (
            <div className="mt-5">
              <ListenButton url={audioUrl} label={labels.listen} />
            </div>
          )}
          <p className="mt-6 max-w-md text-xs leading-relaxed text-muted">{labels.methodNote}</p>
          <button
            type="button"
            onClick={() => {
              // lecture déclenchée dans le geste du clic — requis par les navigateurs
              // mobiles stricts pour débloquer l'audio (l'effet seul n'y suffit pas)
              if (audioUrl) playVerse(audioUrl)
              setPhase('repeat')
            }}
            className="mt-6 rounded-full bg-forest-800 px-8 py-3 font-medium text-ivory shadow-soft transition-colors hover:bg-forest-900"
          >
            {labels.repeatPhase} →
          </button>
        </div>
      )}

      {/* répétition avec masquage progressif */}
      {phase === 'repeat' && verse && (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <p className="text-sm font-medium uppercase tracking-wide text-ochre">{labels.repeatPhase}</p>
          <RepeatVerse verse={verse} ratio={maskRatio(reps)} seed={seed} arabicSize={arabicSize} />
          {audioUrl && (
            <div className="mt-5 flex items-center justify-center gap-2">
              <ListenButton url={audioUrl} label={labels.listen} />
              <LoopToggle label={labels.loop} />
              <RateCycler label={labels.speed} />
            </div>
          )}
          <div className="mt-8 flex gap-1.5" aria-hidden>
            {Array.from({ length: REPS_TARGET }).map((_, i) => (
              <span key={i} className={`h-2 w-2 rounded-full transition-colors ${i < reps ? 'bg-ochre' : 'bg-line/60'}`} />
            ))}
          </div>
          <button
            type="button"
            onClick={tapRecited}
            className="mt-6 rounded-full bg-forest-800 px-10 py-4 text-lg font-medium text-ivory shadow-soft transition-all hover:bg-forest-900 active:scale-95"
          >
            {labels.recited} · {reps}/{REPS_TARGET}
          </button>
        </div>
      )}

      {/* test de mémoire */}
      {phase === 'test' && verse && (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <p className="text-sm font-medium uppercase tracking-wide text-ochre">{labels.testPhase}</p>
          <p className={`mt-6 max-w-2xl ${arabicSize}`}>
            <MaskedVerse text={verse.ar} ratio={revealed ? 0 : 1} seed={seed} className="text-ink" />
          </p>
          {revealed && (
            <>
              {verse.tr && <p className="mt-4 max-w-xl text-sm italic leading-relaxed text-muted">{verse.tr}</p>}
              <p className="mt-3 max-w-xl leading-relaxed text-ink/80">{verse.translation}</p>
              {audioUrl && (
                <div className="mt-4">
                  <ListenButton url={audioUrl} label={labels.listen} />
                </div>
              )}
            </>
          )}
          {!revealed ? (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="mt-8 rounded-full border border-forest-700 px-8 py-3 font-medium text-forest-800 transition-colors hover:bg-forest-50"
            >
              {labels.reveal}
            </button>
          ) : (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => grade('fragile')}
                className="rounded-full border border-ochre px-6 py-3 font-medium text-ochre transition-colors hover:bg-ochre-soft"
              >
                {labels.fragile}
              </button>
              <button
                type="button"
                onClick={() => grade('known')}
                className="rounded-full bg-forest-800 px-8 py-3 font-medium text-ivory shadow-soft transition-colors hover:bg-forest-900"
              >
                {labels.iKnow}
              </button>
            </div>
          )}
        </div>
      )}

      {/* enfilage de la chaîne */}
      {phase === 'chain' && (
        <div className="flex flex-1 flex-col py-8">
          <p className="text-center text-sm font-medium uppercase tracking-wide text-ochre">{labels.chainPhase}</p>
          <p className="mx-auto mt-2 max-w-md text-center text-xs leading-relaxed text-muted">{labels.chainHint}</p>
          <div className="mt-3 flex items-center justify-center gap-2">
            {chainUrls.length > 1 && <ListenQueueButton urls={chainUrls} label={labels.listenChain} />}
            <button type="button" onClick={() => setChainMasked((v) => !v)} className="rounded-full border border-line px-4 py-1.5 text-xs text-muted transition-colors hover:text-ink">
              {chainMasked ? labels.showAll : labels.maskAll}
            </button>
          </div>
          <div className="mx-auto mt-6 w-full max-w-2xl space-y-6">
            {chain.map((seg) => (
              <div key={seg.n} className="rounded-card bg-paper/70 p-5 ring-1 ring-line/50">
                <p className={`${arabicSize} text-ink`}>
                  <MaskedVerse text={seg.ar} ratio={chainMasked ? 0.85 : 0} seed={`${plan.kind}:${plan.ref}:${seg.n}`} />
                  <span className="mx-1 inline-flex h-7 w-7 items-center justify-center rounded-full border border-ochre/50 align-middle font-sans text-xs text-ochre">{seg.n}</span>
                </p>
              </div>
            ))}
          </div>
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={finish}
              className="rounded-full bg-forest-800 px-8 py-3 font-medium text-ivory shadow-soft transition-colors hover:bg-forest-900"
            >
              {labels.finishSession}
            </button>
          </div>
        </div>
      )}

      {/* fin de session */}
      {phase === 'done' && (
        <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-forest-800 text-2xl text-ivory">✓</div>
          <p className="mt-5 font-display text-2xl text-forest-900">{labels.sessionDone}</p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">{labels.sessionDoneDetail}</p>
          <button
            type="button"
            onClick={onDone}
            className="mt-8 rounded-full bg-forest-800 px-8 py-3 font-medium text-ivory shadow-soft transition-colors hover:bg-forest-900"
          >
            {labels.backToHub}
          </button>
        </div>
      )}
    </div>
  )
}
