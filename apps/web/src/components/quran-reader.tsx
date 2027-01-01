'use client'

import { ReadingProgress } from '@/components/reading-progress'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ListenQueueButton, LoopToggle, ModeSelect, RateCycler, ReciterSelect } from '@/components/hifz/player-controls'
import { globalAyahFromUrl, globalAyahNumber, loadAudioMode, loadReciter, queueForMode, queueState, saveAudioMode, saveReciter, stopPlayback, subscribeAudio, verseAudioUrl, withBasmalas, type AudioMode, type ReciterId } from '@/lib/hifz/audio'
import type { HifzLabels } from '@/lib/hifz/labels'
import indexData from '@/content/quran/index.json'
import { hizbOfVerse } from '@/lib/quran/hizb'
import { bookmarkInPassage, readingSnapshot, saveBookmark } from '@/lib/quran/reading-progress'

type Verse = { n: number; ar: string; fr: string; en: string; tr: string; juz: number; surah?: number }

/** En-tete de sourate affichee a la frontiere dans la lecture multi-sourates (juz). */
export type SurahHeading = { fr: string; ar: string; verseCount: number; revelation: string; bismillah: string | null }

type Props = {
  surah: number
  hifz: HifzLabels
  nameFr: string
  nameAr: string
  nameMeaning?: string
  revelation: string
  verseCount: number
  bismillah: string | null
  verses: Verse[]
  translationLang: 'fr' | 'en'
  labels: { arabic: string; french: string; transliteration: string; verses: string; meccan: string; medinan: string; settings: string; tr: string; fr: string; en: string }
  /** Lecture multi-sourates (juz) : noms par numero de sourate, en-tetes aux frontieres. */
  surahHeadings?: Record<number, SurahHeading>
  /** Le titre de sourate en tete est rendu par la page appelante (juz) — ne pas le dupliquer. */
  hideHeader?: boolean
  /** Libelle du bouton d'ecoute continue — « Écouter la sourate » par defaut, « Écouter le juz » sinon. */
  listenLabel?: string
  /** Suivi de lecture : la position est enregistree au fil du defilement pour « Reprendre ». */
  bookmarkContext?: { kind: 'surah' | 'juz'; id: number }
}

type QuranFont = 'naskh' | 'amiri' | 'maghribi'
const QURAN_FONT_KEY = 'jamah-quran-font'
const QURAN_FONT_FAMILY: Record<QuranFont, string> = {
  naskh: 'var(--font-naskh)',
  amiri: 'var(--font-amiri-quran), var(--font-amiri)',
  maghribi: "'Bouazzi Maghribi', var(--font-amiri-quran), var(--font-amiri)",
}
const loadQuranFont = (): QuranFont => {
  if (typeof window === 'undefined') return 'naskh'
  const saved = window.localStorage.getItem(QURAN_FONT_KEY)
  return saved === 'amiri' || saved === 'maghribi' ? saved : 'naskh'
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d])

type ScrollTarget = { id: string; start: number; end: number; source: number | null; automatic: boolean }

function explicitScrollTarget(): ScrollTarget | null {
  const m = window.location.hash.match(/^#(?:s(\d+))?v(\d+)$/)
  if (!m) return null
  const start = Number(m[2])
  const source = m[1] ? Number(m[1]) : null
  const range = new URLSearchParams(window.location.search).get('passage')?.match(/^(\d+)-(\d+)$/)
  const end = range && Number(range[1]) === start ? Math.max(start, Number(range[2])) : start
  return { id: window.location.hash.slice(1), start, end, source, automatic: false }
}

function storedScrollTarget(verses: Verse[], fallbackSurah: number, multi: boolean): ScrollTarget | null {
  if (window.location.hash || new URLSearchParams(window.location.search).has('passage')) return null
  const bookmark = bookmarkInPassage(readingSnapshot().bookmark, verses, fallbackSurah)
  if (!bookmark) return null
  return {
    id: multi ? `s${bookmark.surah}v${bookmark.verse}` : `v${bookmark.verse}`,
    start: bookmark.verse,
    end: bookmark.verse,
    source: multi ? bookmark.surah : null,
    automatic: true,
  }
}

export function QuranReader({ surah, hifz, nameFr, nameAr, nameMeaning, revelation, verseCount, bismillah, verses, translationLang, labels, surahHeadings, hideHeader, listenLabel, bookmarkContext }: Props) {
  // La traduction suit la langue d'interface : anglais en /en/, français sinon ;
  // repli sur le français pour un verset sans anglais (ne devrait pas arriver).
  const trans = (v: Verse) => (translationLang === 'en' && v.en ? v.en : v.fr)
  const [showAr, setShowAr] = useState(true)
  const [showFr, setShowFr] = useState(true)
  const [showTr, setShowTr] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [highlight, setHighlight] = useState<[number, number, number | null] | null>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const readingTop = useRef(128)

  useEffect(() => {
    const bar = toolbar.current
    if (!bar) return
    const measure = () => {
      readingTop.current = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight + 12
      bar.parentElement?.style.setProperty('--verse-top', `${readingTop.current}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  // recitateur : preference persistante — initialiseur paresseux, les url audio
  // ne touchent jamais le DOM, le rendu serveur et client restent identiques
  const [reciter, setReciter] = useState<ReciterId>(() => loadReciter())
  // style calligraphique coranique : preference persistante, appliquee en variable css
  const [quranFont, setQuranFont] = useState<QuranFont>(() => loadQuranFont())
  const chooseQuranFont = (id: QuranFont) => {
    window.localStorage.setItem(QURAN_FONT_KEY, id)
    setQuranFont(id)
  }
  // changement de recitateur en cours d'ecoute : on arrete net — la file en cours
  // garde les url de l'ancienne voix, l'utilisateur relance avec la nouvelle
  const chooseReciter = (id: ReciterId) => {
    saveReciter(id)
    setReciter(id)
    stopPlayback()
  }

  // langue d'ecoute : arabe, francais ou alterne — preference persistante,
  // un changement arrete la lecture en cours (les url de la file ne sont plus les memes)
  const [audioMode, setAudioMode] = useState<AudioMode>(() => loadAudioMode())
  const chooseAudioMode = (m: AudioMode) => {
    saveAudioMode(m)
    setAudioMode(m)
    stopPlayback()
  }

  // multi-sourates (juz) : chaque verset porte sa sourate, sinon celle du lecteur
  const verseSurah = (v: Verse) => v.surah ?? surah
  const audioGlobals = useMemo(
    () => verses.map((v) => globalAyahNumber(indexData, verseSurah(v), v.n)!),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [verses, surah]
  )
  const audioUrls = useMemo(
    // la basmala récitée ouvre chaque sourate de la file — jamais dans les fichiers
    // verset par verset (structurel), insérée ici à la construction
    () => queueForMode(withBasmalas(indexData, audioGlobals.map((g) => verseAudioUrl(reciter, g))), audioMode),
    [reciter, audioGlobals, audioMode]
  )
  // groupes consecutifs par sourate : les en-tetes de frontiere et les blocs
  // continus coupent proprement a chaque changement de sourate
  const groups = useMemo(() => {
    const out: { surah: number; verses: { v: Verse; index: number }[] }[] = []
    verses.forEach((v, index) => {
      const sn = verseSurah(v)
      if (!out.length || out[out.length - 1].surah !== sn) out.push({ surah: sn, verses: [] })
      out[out.length - 1].verses.push({ v, index })
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verses, surah])
  const multi = surahHeadings !== undefined
  const vid = (v: Verse) => (multi ? `s${verseSurah(v)}v${v.n}` : `v${v.n}`)

  // suivi visuel de l'ecoute continue : le verset en cours est mis en valeur
  // et ramene a l'ecran quand il en sort — la lecture suit la recitation
  const queue = useSyncExternalStore(subscribeAudio, queueState, queueState)
  // suivi par numero global : en mode alterne le verset sonne deux fois (arabe puis
  // francais) mais la mise en valeur vise le meme verset dans les deux cas
  const activeIdx = queue.active && queue.url
    ? audioGlobals.indexOf(globalAyahFromUrl(queue.url) ?? -1)
    : -1
  useEffect(() => {
    if (activeIdx < 0) return
    const target = document.getElementById(vid(verses[activeIdx]))
    if (!target) return
    const r = target.getBoundingClientRect()
    if (r.top < readingTop.current || r.bottom > window.innerHeight - 150) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx])
  const playingAt = (index: number) => activeIdx === index

  // Arrivée depuis la recherche ou la reprise (#v42, éventuellement ?passage=42-44) :
  // on surligne le passage et on corrige le défilement plusieurs fois. Sans cible
  // explicite, le lecteur restaure le marque-page local quand son verset appartient
  // au passage affiché — la réouverture de la sourate ne repart alors pas en haut.
  useEffect(() => {
    const storedTarget = storedScrollTarget(verses, surah, multi)
    let activeTarget: ScrollTarget | null = null
    let interrupted = false
    const correctScroll = () => {
      if (interrupted || !activeTarget) return false
      const el = document.getElementById(activeTarget.id)
      if (!el) return false
      if (Math.abs(el.getBoundingClientRect().top - readingTop.current) > 2) {
        el.scrollIntoView({ block: 'start' })
      }
      return true
    }
    const apply = (allowStored = false) => {
      activeTarget = explicitScrollTarget() ?? (allowStored ? storedTarget : null)
      setHighlight(activeTarget ? [activeTarget.start, activeTarget.end, activeTarget.source] : null)
      window.requestAnimationFrame(() => correctScroll())
    }
    const interrupt = () => { interrupted = true }
    const interruptKeys = (event: KeyboardEvent) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) interrupt()
    }
    apply(true)
    const onHashChange = () => apply(false)
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('wheel', interrupt, { passive: true })
    window.addEventListener('touchmove', interrupt, { passive: true })
    window.addEventListener('keydown', interruptKeys)
    document.fonts?.ready.then(() => correctScroll()).catch(() => {})
    const retries = [250, 900, 1800].map((delay) => window.setTimeout(correctScroll, delay))
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('wheel', interrupt)
      window.removeEventListener('touchmove', interrupt)
      window.removeEventListener('keydown', interruptKeys)
      retries.forEach((timer) => window.clearTimeout(timer))
    }
  }, [multi, surah, verses])

  // debuts de hizb dans ce passage : le verset dont le hizb differe du precedent
  // (sauf le tout premier verset — la borne y est deja visible en en-tete de section)
  const hizbStartAt = useMemo(() => {
    const marks = new Map<number, number>()
    verses.forEach((v, index) => {
      if (index === 0) return
      const cur = hizbOfVerse(verseSurah(v), v.n)
      const prev = hizbOfVerse(verseSurah(verses[index - 1]), verses[index - 1].n)
      if (cur !== null && cur !== prev) marks.set(index, cur)
    })
    return marks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verses, surah])

  // marque-page automatique : la position de lecture est enregistree au fil du
  // defilement (debounce) — la page du Coran propose alors « Reprendre la lecture ».
  // positions mesurees une fois les polices chargees et aux changements de mise en page,
  // la recherche au defilement est une simple dichotomie.
  useEffect(() => {
    if (!bookmarkContext) return
    const ctx = bookmarkContext
    let positions: { top: number; surah: number; n: number }[] = []
    const measure = () => {
      positions = []
      for (const v of verses) {
        const el = document.getElementById(vid(v))
        if (el) positions.push({ top: el.getBoundingClientRect().top + window.scrollY, surah: verseSurah(v), n: v.n })
      }
    }
    let measured = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        if (!measured) {
          measure()
          measured = true
        }
        if (!positions.length) return
        const line = window.scrollY + readingTop.current + 2
        let cur = positions[0]
        for (const p of positions) {
          if (p.top <= line) cur = p
          else break
        }
        saveBookmark({ kind: ctx.kind, id: ctx.id, surah: cur.surah, verse: cur.n })
      }, 500)
    }
    const remeasure = () => {
      measured = false
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', remeasure)
    document.fonts?.ready.then(() => remeasure()).catch(() => {})
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', remeasure)
      if (timer) clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarkContext?.kind, bookmarkContext?.id, verses, showAr, showFr, showTr, quranFont])

  // medaillon de debut de hizb — inspire des marges du mushaf
  const hizbMark = (index: number) => {
    const hizb = hizbStartAt.get(index)
    if (!hizb) return null
    return (
      <span
        key={`hizb-${index}`}
        className="mx-1.5 inline-grid size-8 translate-y-1 place-items-center rounded-full border border-ochre/70 bg-ivory align-middle text-[0.62rem] font-semibold leading-none text-ochre"
        title={`${hifz.hizb} ${hizb}`}
      >
        {toArabicDigits(hizb)}
      </span>
    )
  }

  const toggle = (key: 'ar' | 'fr' | 'tr') => {
    if ((key === 'ar' ? !showFr && !showTr : key === 'fr' ? !showAr && !showTr : !showAr && !showFr)) return
    if (key === 'ar') setShowAr((v) => !v)
    if (key === 'fr') setShowFr((v) => !v)
    if (key === 'tr') setShowTr((v) => !v)
  }
  const pill = (active: boolean) =>
    `min-h-10 shrink-0 rounded-full border px-3 text-sm font-medium transition-colors sm:px-4 ${
      active ? 'border-forest-700 bg-forest-800 text-ivory' : 'border-line bg-paper/70 text-ink/70 hover:border-forest-600'
    }`
  const inHighlight = (n: number, index: number) => highlight !== null && n >= highlight[0] && n <= highlight[1]
    && (highlight[2] === null || highlight[2] === verseSurah(verses[index]))
  const hl = (n: number, index: number) =>
    inHighlight(n, index)
      ? ' rounded bg-ochre/25 box-decoration-clone transition-colors'
      : playingAt(index)
        ? ' rounded bg-forest-700/15 box-decoration-clone transition-colors'
        : ''

  // en-tete de frontiere de sourate (lecture par juz) : nom, contexte, et la
  // bismillah quand la sourate commence dans ce passage — jamais pour une reprise en cours
  const heading = (sn: number, firstVerse: number) => {
    if (!multi) return null
    const h = surahHeadings?.[sn]
    if (!h) return null
    return (
      <div className="mt-12 text-center">
        <p lang="ar" dir="rtl" className="quran-ar font-display text-2xl text-forest-900 md:text-3xl">
          {h.ar}
        </p>
        <p className="mt-1 text-xs text-muted">
          {h.fr} · {h.verseCount} {labels.verses} · {h.revelation === 'Meccan' ? labels.meccan : labels.medinan}
        </p>
        {firstVerse === 1 && h.bismillah && (
          <p lang="ar" dir="rtl" className="quran-ar mt-4 font-display text-xl leading-relaxed text-forest-800">
            {h.bismillah}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="quran-reader" style={{ ['--quran-active-font' as never]: QURAN_FONT_FAMILY[quranFont] }}>
      <ReadingProgress />
      {!hideHeader && (
      <header className="mb-6 mt-6 text-center">
        <h1 className="quran-ar font-display text-3xl text-forest-900 md:text-4xl" lang="ar" dir="rtl">
          {nameAr}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {nameFr}
          {nameMeaning ? <span className="italic"> — {nameMeaning}</span> : null} · {verseCount} {labels.verses} · {revelation === 'Meccan' ? labels.meccan : labels.medinan}
        </p>
      </header>
      )}

      <div ref={toolbar} className="sticky top-16 z-30 -mx-4 border-y border-line/60 bg-ivory/95 px-4 py-2 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <ListenQueueButton urls={audioUrls} label={listenLabel ?? hifz.listenSurah} continueBeyond={!multi} />
          <button
            type="button"
            aria-expanded={showSettings}
            aria-controls="quran-settings"
            onClick={() => setShowSettings((v) => !v)}
            className={pill(showSettings)}
          >
            {labels.settings}
          </button>
        </div>
        <div id="quran-settings" hidden={!showSettings} className="mt-2 border-t border-line/60 pt-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => toggle('ar')} className={pill(showAr)} aria-pressed={showAr}>
              {labels.arabic}
            </button>
            <button type="button" onClick={() => toggle('fr')} className={pill(showFr)} aria-pressed={showFr}>
              {labels.french}
            </button>
            <button type="button" onClick={() => toggle('tr')} className={pill(showTr)} aria-pressed={showTr}>
              {labels.transliteration}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
            <select
              value={quranFont}
              onChange={(e) => chooseQuranFont(e.target.value as QuranFont)}
              aria-label={hifz.scriptStyle}
              title={hifz.scriptStyle}
              className="h-9 max-w-[5.75rem] rounded-full border border-line bg-paper px-2 text-xs text-ink transition-colors hover:border-forest-600"
            >
              <option value="naskh">Naskh — نسخ</option>
              <option value="amiri">Amiri — أميري</option>
              <option value="maghribi">Maghribi — مغربي</option>
            </select>
            <ReciterSelect label={hifz.reciter} reciter={reciter} onChange={chooseReciter} />
            <ModeSelect
              label={hifz.audioMode}
              options={{ ar: hifz.modeAr, fr: hifz.modeFr, arfr: hifz.modeArfr }}
              mode={audioMode}
              onChange={chooseAudioMode}
            />
            <LoopToggle label={hifz.loop} />
            <RateCycler label={hifz.speed} />
          </div>
        </div>
      </div>

      {!hideHeader && bismillah && (
        <div className="mt-8 text-center">
          <p className="quran-ar font-display text-2xl leading-relaxed text-forest-900" lang="ar" dir="rtl">
            {bismillah}
          </p>
          {showTr && <p className="mt-1 text-sm italic text-ink/70">{labels.tr}</p>}
          {showFr && <p className="mt-1 text-sm text-ink/80">{translationLang === 'en' ? labels.en : labels.fr}</p>}
        </div>
      )}

      {showTr
        ? groups.map((g) => (
            <div key={`tr-${g.surah}-${g.verses[0].v.n}`}>
              {heading(g.surah, g.verses[0].v.n)}
              <ol className="mt-8 space-y-7">
                {g.verses.map(({ v, index }) => (
                  <li key={vid(v)} id={vid(v)} className={`rounded-xl px-3 py-3 -mx-3${inHighlight(v.n, index) ? ' bg-ochre/15 ring-1 ring-ochre/30' : playingAt(index) ? ' bg-forest-700/10 ring-1 ring-forest-700/40' : ''}`}>
                    <div className="mb-2 flex items-center gap-2">
                      <span className="inline-grid size-7 place-items-center rounded-full border border-ochre/50 text-[0.85rem] text-ochre">
                        {toArabicDigits(v.n)}
                      </span>
                      <span className="text-xs tabular-nums text-muted">[{v.n}]</span>
                      {hizbMark(index) ? <span className="ms-auto">{hizbMark(index)}</span> : null}
                    </div>
                    {showAr && (
                      <p lang="ar" dir="rtl" className="quran-ar text-right font-display text-[1.45rem] leading-[2.2] text-ink md:text-[1.65rem]">
                        {v.ar}
                      </p>
                    )}
                    <p className={`text-[0.98rem] italic leading-relaxed text-ink/75${showAr ? ' mt-2' : ''}`}>{v.tr}</p>
                    {showFr && <p className="mt-1.5 text-[1.02rem] leading-relaxed text-ink/90">{trans(v)}</p>}
                  </li>
                ))}
              </ol>
            </div>
          ))
        : null}

      {!showTr &&
        groups.map((g) => (
          <div key={`${g.surah}-${g.verses[0].v.n}`}>
            {heading(g.surah, g.verses[0].v.n)}
            {showAr && (
              <section aria-label={labels.arabic} className="mt-8">
                <p lang="ar" dir="rtl" className="quran-ar text-justify font-display text-[1.55rem] leading-[2.6] text-ink md:text-[1.8rem]">
                  {g.verses.map(({ v, index }) => (
                    <span key={vid(v)} id={vid(v)} className={hl(v.n, index)}>
                      {hizbMark(index)}
                      {v.ar}{' '}
                      <span className="inline-grid size-7 translate-y-1 place-items-center rounded-full border border-ochre/50 align-middle text-[0.85rem] text-ochre">
                        {toArabicDigits(v.n)}
                      </span>{' '}
                    </span>
                  ))}
                </p>
              </section>
            )}
            {showFr && (
              <section aria-label={labels.french} className={`mt-8${showAr ? ' border-t border-line/60 pt-6' : ''}`}>
                <p className="text-[1.05rem] leading-[2] text-ink/90">
                  {g.verses.map(({ v, index }) => (
                    <span key={`t${vid(v)}`} id={showAr ? undefined : vid(v)} className={hl(v.n, index)}>
                      <a href={`#${vid(v)}`} className="font-display text-[0.8rem] text-ochre">
                        [{v.n}]
                      </a>{' '}
                      {trans(v)}{' '}
                    </span>
                  ))}
                </p>
              </section>
            )}
          </div>
        ))}
    </div>
  )
}
