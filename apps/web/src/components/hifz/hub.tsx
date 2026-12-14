'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Locale } from '@/i18n/config'
import type { HifzLabels } from '@/lib/hifz/labels'
import type { Entry, Plan, Segment } from '@/lib/hifz/types'
import { hifzStore } from '@/lib/hifz/db'
import { isDueToday } from '@/lib/hifz/srs'
import { RECITERS, globalAyahNumber, loadReciter, playVerse, saveReciter, verseAudioUrl, type ReciterId } from '@/lib/hifz/audio'
import { HifzSession } from './session'
import { VocabSection } from './vocab-section'

/**
 * Espace personnel de mémorisation — tableau de bord, création de plan, session.
 * Tout est local à l'appareil : pas de compte, pas de serveur, disponible hors-ligne.
 */

type SurahMeta = { surah: number; nameFr: string; nameAr: string; verseCount: number }

type View =
  | { kind: 'dashboard' }
  | { kind: 'picker'; preselect?: number }
  | { kind: 'pace'; surah: SurahMeta }
  | { kind: 'session'; plan: Plan }

type SurahData = {
  surah: number
  verses: Array<{ n: number; ar: string; tr?: string; trw?: string[]; fr?: string; en?: string }>
}

async function loadSurah(n: number): Promise<SurahData | null> {
  try {
    return (await import(`@/content/quran/surah-${n}.json`)).default as unknown as SurahData
  } catch {
    return null
  }
}

function surahName(meta: SurahMeta | undefined, locale: Locale): { primary: string; arabic: string } {
  if (!meta) return { primary: '', arabic: '' }
  const arabic = meta.nameAr.replace(/^سُورَةُ\s*/, '')
  if (locale === 'ar') return { primary: arabic, arabic: '' }
  return { primary: meta.nameFr, arabic }
}

export function HifzHub({ locale, labels, surahIndex }: { locale: Locale; labels: HifzLabels; surahIndex: SurahMeta[] }) {
  const [view, setView] = useState<View>({ kind: 'dashboard' })
  const [plans, setPlans] = useState<Plan[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [confirmDrop, setConfirmDrop] = useState<string | null>(null)
  const [sessionData, setSessionData] = useState<{ segments: Segment[]; chain: Segment[] } | null>(null)
  // premier rendu = indicateur de chargement dans tous les cas : pas d'écart d'hydratation
  const [reciter, setReciter] = useState<ReciterId>(() => loadReciter())

  const refresh = useCallback(async () => {
    const [p, e] = await Promise.all([hifzStore.plans(), hifzStore.entries()])
    setPlans(p.sort((a, b) => b.touchedAt - a.touchedAt))
    setEntries(e)
    setLoading(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([hifzStore.plans(), hifzStore.entries()]).then(([p, e]) => {
      if (cancelled) return
      const sorted = p.sort((a, b) => b.touchedAt - a.touchedAt)
      setPlans(sorted)
      setEntries(e)
      setLoading(false)
      // ouverture directe avec ?surah=N (depuis la page de lecture) — traitée une fois
      // les données chargées, dans cette callback asynchrone
      const wanted = new URLSearchParams(window.location.search).get('surah')
      if (!wanted) return
      window.history.replaceState(null, '', window.location.pathname)
      const meta = surahIndex.find((s) => s.surah === Number(wanted))
      if (!meta) return
      const existing = sorted.find((pl) => pl.kind === 'quran' && pl.ref === meta.surah)
      if (existing) startSession(existing, e)
      else setView({ kind: 'pace', surah: meta })
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const dueByPlan = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of entries) {
      if (isDueToday(e.due)) map.set(e.key.split(':').slice(0, 2).join(':'), (map.get(e.key.split(':').slice(0, 2).join(':')) ?? 0) + 1)
    }
    return map
  }, [entries])

  const totalDue = useMemo(() => Array.from(dueByPlan.values()).reduce((a, b) => a + b, 0), [dueByPlan])

  const learnedByPlan = useMemo(() => {
    const map = new Map<string, { learned: number; consolidated: number }>()
    for (const e of entries) {
      const key = e.key.split(':').slice(0, 2).join(':')
      const cur = map.get(key) ?? { learned: 0, consolidated: 0 }
      cur.learned += 1
      if (e.status === 'known') cur.consolidated += 1
      map.set(key, cur)
    }
    return map
  }, [entries])

  function segmentsOf(data: SurahData): Segment[] {
    return data.verses.map((v) => ({
      n: v.n,
      ar: v.ar,
      // la translittération mot à mot (alignée) prime sur l'ancienne en bloc :
      // cohérente avec le masquage synchronisé et plus fidèle à la récitation
      tr: v.trw ? v.trw.join(' ') : (v.tr ?? ''),
      trw: v.trw,
      audio: globalAyahNumber(surahIndex, data.surah, v.n) ?? undefined,
      translation: (locale === 'en' ? v.en : v.fr) ?? v.fr ?? v.en ?? '',
    }))
  }

  async function startSession(plan: Plan, entriesOverride?: Entry[]) {
    const data = await loadSurah(plan.ref)
    if (!data) return
    const all = segmentsOf(data)
    // révisions dues d'abord (la tradition : la révision avant la leçon nouvelle),
    // puis les versets nouveaux du jour selon le rythme choisi
    const source = entriesOverride ?? entries
    const dueKeys = new Set(
      source.filter((e) => e.kind === plan.kind && e.ref === plan.ref && isDueToday(e.due)).map((e) => e.n)
    )
    const reviews = all.filter((s) => dueKeys.has(s.n))
    const fresh = plan.position <= plan.total ? all.slice(plan.position - 1, plan.position - 1 + plan.pace) : []
    let segments = [...reviews, ...fresh]
    let chain: Segment[] = []
    if (fresh.length > 0) {
      // enfilage : les nouveaux versets rattachés aux trois qui précèdent
      const firstNew = fresh[0].n
      const lastNew = fresh[fresh.length - 1].n
      const chainStart = Math.max(1, firstNew - 3)
      chain = all.filter((s) => s.n >= chainStart && s.n <= lastNew)
    }
    if (segments.length === 0) {
      // rien de dû et rien de nouveau (sourate terminée ou jour complété) :
      // session de consolidation — la mémorisation ne finit jamais, la révision
      // porte sur les versets les plus fragiles d'abord, enfilés à la fin
      const weakest = source
        .filter((e) => e.kind === plan.kind && e.ref === plan.ref)
        .sort((a, b) => a.step - b.step || a.updatedAt - b.updatedAt)
        .slice(0, Math.max(plan.pace * 2, 5))
        .map((e) => e.n)
      segments = all.filter((s) => weakest.includes(s.n))
      if (segments.length === 0) {
        // aucune entrée enregistrée (ne devrait pas arriver) : reprise des derniers versets
        segments = all.slice(Math.max(0, plan.total - plan.pace))
      }
      chain = segments.length > 1 ? segments : []
    }
    if (segments.length === 0) return
    // amorce l'écoute dans le geste du clic quand la session s'ouvre sur une
    // découverte (les révisions commencent en test, dans le silence) — sur mobile
    // strict, ce premier play() dans un geste débloque l'élément pour toute la session
    if (segments[0]?.audio && plan.position <= segments[0].n) {
      playVerse(verseAudioUrl(reciter, segments[0].audio))
    }
    setSessionData({ segments, chain })
    setView({ kind: 'session', plan })
  }

  async function createPlan(surah: SurahMeta, pace: number) {
    const plan: Plan = {
      id: `quran-${surah.surah}`,
      kind: 'quran',
      ref: surah.surah,
      pace,
      position: 1,
      total: surah.verseCount,
      createdAt: Date.now(),
      touchedAt: Date.now(),
    }
    await hifzStore.putPlan(plan)
    await refresh()
    const entriesNow = await hifzStore.entries()
    setEntries(entriesNow)
    startSession(plan)
  }

  async function dropPlan(id: string) {
    await hifzStore.deletePlan(id)
    setConfirmDrop(null)
    await refresh()
  }

  if (loading) {
    return <div className="py-20 text-center text-sm text-muted">…</div>
  }

  /* ---------- session en cours ---------- */
  if (view.kind === 'session' && sessionData) {
    return (
      <HifzSession
        segments={sessionData.segments}
        chain={sessionData.chain}
        plan={view.plan}
        reciter={reciter}
        labels={labels}
        onDone={() => {
          setSessionData(null)
          setView({ kind: 'dashboard' })
          refresh()
        }}
      />
    )
  }

  /* ---------- choix du rythme ---------- */
  if (view.kind === 'pace') {
    const surah = view.surah
    return (
      <div className="mx-auto max-w-lg py-10">
        <p className="text-center text-sm uppercase tracking-wide text-ochre">{labels.newPlan}</p>
        <h2 className="mt-3 text-center font-serif text-2xl font-semibold text-ink">
          {surah.surah}. {surahName(surah, locale).primary}
          {surahName(surah, locale).arabic && (
            <span lang="ar" dir="rtl" className="ms-3 font-quran text-2xl text-ink/70">{surahName(surah, locale).arabic}</span>
          )}
        </h2>
        <p className="mt-2 text-center text-sm text-muted">
          {surah.verseCount} {labels.verses}
        </p>
        <p className="mt-8 text-center text-sm font-medium text-ink">{labels.choosePace}</p>
        <div className="mt-4 flex justify-center gap-3">
          {[1, 2, 3, 5].map((pace) => (
            <button
              key={pace}
              type="button"
              onClick={() => createPlan(surah, pace)}
              className="flex h-16 w-16 flex-col items-center justify-center rounded-card border border-line bg-paper shadow-soft transition-all hover:border-forest-600 hover:bg-forest-50"
            >
              <span className="font-display text-2xl text-forest-800">{pace}</span>
              <span className="text-[10px] text-muted">{labels.paceUnit}</span>
            </button>
          ))}
        </div>
        <div className="mt-8 text-center">
          <button type="button" onClick={() => setView({ kind: 'picker' })} className="text-sm text-muted transition-colors hover:text-ink">
            ← {labels.chooseSurah}
          </button>
        </div>
      </div>
    )
  }

  /* ---------- sélecteur de sourate ---------- */
  if (view.kind === 'picker') {
    return (
      <div className="py-8">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-serif text-xl font-semibold text-ink">{labels.chooseSurah}</h2>
          <button type="button" onClick={() => setView({ kind: 'dashboard' })} className="text-sm text-muted transition-colors hover:text-ink">
            ✕
          </button>
        </div>
        <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {surahIndex.map((surah) => {
            const existing = plans.find((p) => p.kind === 'quran' && p.ref === surah.surah)
            return (
              <li key={surah.surah}>
                <button
                  type="button"
                  disabled={!!existing}
                  onClick={() => setView({ kind: 'pace', surah })}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-line/50 bg-paper/60 p-2.5 text-start transition-colors hover:border-forest-600 hover:bg-forest-50 disabled:opacity-40"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-800 text-xs font-semibold text-ivory">
                    {surah.surah}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span lang={locale === 'ar' ? 'ar' : undefined} dir={locale === 'ar' ? 'rtl' : undefined} className={`block truncate text-sm font-medium text-ink${locale === 'ar' ? ' font-quran text-base' : ''}`}>{surahName(surah, locale).primary}</span>
                    <span className="block text-[11px] text-muted">
                      {surah.verseCount} {labels.verses}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    )
  }

  /* ---------- tableau de bord ---------- */
  return (
    <div className="space-y-8 py-2">
      <header className="pt-2 text-center">
        <h1 className="font-serif text-3xl font-semibold text-ink">{labels.hubTitle}</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted">{labels.hubIntro}</p>
        <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted">
          <label htmlFor="hifz-reciter">{labels.reciter}</label>
          <select
            id="hifz-reciter"
            value={reciter}
            onChange={(e) => {
              const id = e.target.value as ReciterId
              setReciter(id)
              saveReciter(id)
            }}
            className="rounded-full border border-line bg-paper px-3 py-1.5 text-sm text-ink shadow-soft"
          >
            {RECITERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </p>
      </header>
      {/* carte du jour */}
      <section className="rounded-panel bg-forest-800 p-6 text-ivory shadow-soft sm:p-8">
        <p className="text-xs font-medium uppercase tracking-widest text-ivory/60">{labels.today}</p>
        {plans.length === 0 ? (
          <div className="mt-4">
            <p className="max-w-xl leading-relaxed text-ivory/90">{labels.empty}</p>
            <button
              type="button"
              onClick={() => setView({ kind: 'picker' })}
              className="mt-5 rounded-full bg-ivory px-6 py-3 font-medium text-forest-900 transition-transform hover:scale-[1.02]"
            >
              {labels.newPlan}
            </button>
          </div>
        ) : totalDue > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <p className="font-display text-2xl">
              {totalDue} {labels.reviewsDue}
            </p>
            <button
              type="button"
              onClick={() => {
                const first = plans.find((p) => (dueByPlan.get(`${p.kind}:${p.ref}`) ?? 0) > 0) ?? plans[0]
                startSession(first)
              }}
              className="rounded-full bg-ivory px-6 py-3 font-medium text-forest-900 transition-transform hover:scale-[1.02]"
            >
              {labels.startReview}
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <p className="leading-relaxed text-ivory/90">{labels.noReviews}</p>
            <button
              type="button"
              onClick={() => startSession(plans[0])}
              className="rounded-full bg-ivory px-6 py-3 font-medium text-forest-900 transition-transform hover:scale-[1.02]"
            >
              {labels.continuePlan} · {plans[0] && surahName(surahIndex.find((s) => s.surah === plans[0].ref), locale).primary}
            </button>
          </div>
        )}
      </section>

      {/* plans en cours */}
      {plans.length > 0 && (
        <section>
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif text-xl font-semibold text-ink">{labels.myPlans}</h2>
            <button
              type="button"
              onClick={() => setView({ kind: 'picker' })}
              className="rounded-full border border-forest-700 px-4 py-2 text-sm font-medium text-forest-800 transition-colors hover:bg-forest-50"
            >
              + {labels.newPlan}
            </button>
          </div>
          <ul className="mt-4 space-y-3">
            {plans.map((plan) => {
              const meta = surahIndex.find((s) => s.surah === plan.ref)
              const stats = learnedByPlan.get(`${plan.kind}:${plan.ref}`) ?? { learned: 0, consolidated: 0 }
              const due = dueByPlan.get(`${plan.kind}:${plan.ref}`) ?? 0
              const pct = Math.round(((plan.position - 1) / plan.total) * 100)
              return (
                <li key={plan.id} className="rounded-card bg-paper p-4 shadow-soft ring-1 ring-line/60 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">
                        {plan.ref}. {surahName(meta, locale).primary}
                        {surahName(meta, locale).arabic && (
                          <span lang="ar" dir="rtl" className="ms-2 font-quran text-lg text-ink/60">
                            {surahName(meta, locale).arabic}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {stats.learned} {labels.learned} · {stats.consolidated} {labels.consolidated}
                        {due > 0 && (
                          <span className="ms-2 rounded-full bg-ochre-soft px-2 py-0.5 font-medium text-ochre">
                            {due} {labels.reviewsDue}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startSession(plan)}
                        className="rounded-full bg-forest-800 px-5 py-2.5 text-sm font-medium text-ivory transition-colors hover:bg-forest-900"
                      >
                        {labels.continuePlan}
                      </button>
                      {confirmDrop === plan.id ? (
                        <span className="flex items-center gap-1.5">
                          <button type="button" onClick={() => dropPlan(plan.id)} className="rounded-full border border-red-800/40 px-3 py-1.5 text-xs text-red-900 hover:bg-red-50">
                            {labels.confirm}
                          </button>
                          <button type="button" onClick={() => setConfirmDrop(null)} className="rounded-full border border-line px-3 py-1.5 text-xs text-muted">
                            {labels.cancel}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          title={labels.confirmDelete}
                          onClick={() => setConfirmDrop(plan.id)}
                          className="rounded-full border border-line px-3 py-2 text-xs text-muted transition-colors hover:text-ink"
                        >
                          {labels.deletePlan}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/50">
                      <div className="h-full rounded-full bg-forest-700 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-medium text-muted">
                      {labels.verseOf} {Math.min(plan.position, plan.total)}/{plan.total} · {pct}%
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* vocabulaire coranique — les mots fréquents en révision espacée */}
      <VocabSection locale={locale} labels={labels} reciter={reciter} verseEntries={entries} surahIndex={surahIndex} />
    </div>
  )
}
