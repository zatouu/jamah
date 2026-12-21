import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { localePath } from '@/lib/paths'
import { getWork, works } from '@/content/works'
import { getVisibleWorks, isWorkVisibleNow } from '@/lib/works-visibility'
import { WorkReaderShell, type ReaderLabels } from '@/components/work-reader'

type Params = { params: Promise<{ lang: string; work: string; page: string }> }

export async function generateStaticParams() {
  const langs = ['fr', 'ar', 'en']
  const visible = new Set((await getVisibleWorks()).map((work) => work.slug))
  const out: { lang: string; work: string; page: string }[] = []
  for (const slug of Object.keys(works)) {
    if (!visible.has(slug)) continue
    const w = works[slug]
    for (let p = 1; p <= w.meta.pages; p++) {
      for (const lang of langs) out.push({ lang, work: slug, page: String(p) })
    }
  }
  return out
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { work, page } = await params
  const w = getWork(work)
  if (!w || !(await isWorkVisibleNow(w))) return {}
  return {
    title: `${w.meta.work} — p. ${page}`,
    description: `Page ${page} des extraits de ${w.meta.work}, lecture bilingue arabe-français.`,
  }
}

const LABELS = {
  fr: {
    sections: 'Sommaire', close: 'Fermer', openToc: 'Ouvrir le sommaire',
    bookmarkAdd: 'Marque-page', bookmarkRemove: 'Retirer le marque-page', progressOf: 'de l’ouvrage',
    page: 'page', prev: 'Page précédente', next: 'Page suivante', backToWork: 'Sommaire de l’ouvrage',
    arabic: 'Texte arabe', french: 'Traduction française', transliteration: 'Translittération',
    translitNote: 'vocalisation et translittération automatiques, à vérifier', ocrNote: 'texte issu de reconnaissance optique, en cours de relecture',
    alignmentNote: 'rapprochement arabe/français automatique, en cours de validation',
  },
  ar: {
    sections: 'الفهرس', close: 'أغلق', openToc: 'افتح الفهرس',
    bookmarkAdd: 'علامة مرجعية', bookmarkRemove: 'إزالة العلامة', progressOf: 'من الكتاب',
    page: 'صفحة', prev: 'الصفحة السابقة', next: 'الصفحة التالية', backToWork: 'فهرس الكتاب',
    arabic: 'النص العربي', french: 'الترجمة الفرنسية', transliteration: 'النطق بالحروف اللاتينية',
    translitNote: 'التشكيل والنطق اللاتيني آليان، يحتاجان إلى التحقق', ocrNote: 'نص مستخرج ضوئياً، قيد المراجعة',
    alignmentNote: 'المطابقة بين العربية والفرنسية آلية، قيد التحقق',
  },
  en: {
    sections: 'Contents', close: 'Close', openToc: 'Open contents',
    bookmarkAdd: 'Bookmark', bookmarkRemove: 'Remove bookmark', progressOf: 'of the work',
    page: 'page', prev: 'Previous page', next: 'Next page', backToWork: 'Table of contents',
    arabic: 'Arabic text', french: 'French translation', transliteration: 'Transliteration',
    translitNote: 'automatic vocalization and transliteration, to be verified', ocrNote: 'machine-read text, review in progress',
    alignmentNote: 'automatic Arabic/French pairing, review in progress',
  },
} satisfies Record<string, ReaderLabels>

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export default async function WorkPageView({ params }: Params) {
  const { lang, work, page } = await params
  const w = getWork(work)
  if (!w || !(await isWorkVisibleNow(w))) notFound()
  const n = Number(page)
  const data = Number.isInteger(n) && n >= 1 && n <= w.meta.pages ? await w.loadPage(n) : null
  if (!data) notFound()
  const l = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr
  const index = await w.loadIndex()

  const workUrl = localePath(lang as 'fr', `bibliotheque/ouvrages/${work}`)
  const passages = data.passages?.filter((passage) => passage.ar || passage.fr)

  return (
    <WorkReaderShell
      work={work}
      workUrl={workUrl}
      page={n}
      total={w.meta.pages}
      indexEntries={index.pages}
      lang={lang}
      labels={l}
    >
      <header className="pt-2 text-center">
        <p className="text-xs uppercase tracking-wide text-muted">{data.section}</p>
        <h1 className="mt-1 font-serif text-2xl font-semibold text-ink">
          {w.meta.work} — {l.page} {digits(lang, n)}
        </h1>
      </header>

      {passages?.length ? (
        <div className="mt-8">
          {passages.map((passage, index) => (
            <div className="passage-pair" key={index}>
              {passage.ar && (
                <section data-text="ar" aria-label={l.arabic}>
                  <p lang="ar" dir="rtl" className="text-justify font-display text-[1.35rem] leading-[2.2] text-ink">
                    {passage.ar}
                  </p>
                </section>
              )}
              {passage.tr && (
                <section data-text="tr" lang="ar-Latn" dir="ltr" aria-label={l.transliteration}>
                  <p>{passage.tr}</p>
                </section>
              )}
              {passage.fr && (
                <section data-text="fr" lang="fr" dir="ltr" aria-label={l.french}>
                  <p className="text-[1.05rem] leading-[1.9] text-ink/90">{passage.fr}</p>
                </section>
              )}
            </div>
          ))}
          <p data-text="ar" className="mt-5 flex items-center gap-1.5 text-xs text-ochre">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-3.5 shrink-0" aria-hidden="true">
              <path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{w.notices?.passage?.[lang as 'fr'] ?? `${l.ocrNote} · ${l.alignmentNote} · ${l.translitNote}`}</span>
          </p>
        </div>
      ) : (
        <>
          {data.ar && (
            <section data-text="ar" aria-label={l.arabic} className="mt-8">
              <p lang="ar" dir="rtl" className="whitespace-pre-line text-justify font-display text-[1.35rem] leading-[2.2] text-ink">
                {data.ar}
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-ochre">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-3.5" aria-hidden="true">
                  <path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {l.ocrNote}
              </p>
            </section>
          )}

          {data.fr && (
            <section data-text="fr" lang="fr" dir="ltr" aria-label={l.french} className="mt-8 border-t border-line/50 pt-8">
              <p className="whitespace-pre-line text-[1.05rem] leading-[1.9] text-ink/90">{data.fr}</p>
            </section>
          )}
        </>
      )}

      <nav className="mt-12 flex items-center justify-between gap-3 border-t border-line/60 pt-6 text-sm">
        {n > 1 ? (
          <Link href={`${workUrl}/${n - 1}`} className="rounded-full border border-line px-4 py-1.5 font-medium text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800">
            ← {l.prev}
          </Link>
        ) : (
          <span />
        )}
        <Link href={workUrl} className="text-muted underline-offset-4 hover:underline">
          {l.backToWork}
        </Link>
        {n < w.meta.pages ? (
          <Link href={`${workUrl}/${n + 1}`} className="rounded-full border border-line px-4 py-1.5 font-medium text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800">
            {l.next} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </WorkReaderShell>
  )
}
