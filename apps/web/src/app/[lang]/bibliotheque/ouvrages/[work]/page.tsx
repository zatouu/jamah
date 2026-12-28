import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Breadcrumb } from '@/components/breadcrumb'
import { localePath } from '@/lib/paths'
import { getWork, translationCredit, works } from '@/content/works'
import { getVisibleWorks, isWorkVisibleNow } from '@/lib/works-visibility'
import { WorkIndexExtras, type WorkIndexLabels } from '@/components/work-index-client'

type Params = { params: Promise<{ lang: string; work: string }> }

export async function generateStaticParams() {
  const visible = new Set((await getVisibleWorks()).map((work) => work.slug))
  return Object.keys(works).filter((slug) => visible.has(slug)).flatMap((work) => [{ lang: 'fr', work }, { lang: 'ar', work }, { lang: 'en', work }])
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { work } = await params
  const w = getWork(work)
  if (!w || !(await isWorkVisibleNow(w))) return {}
  return {
    title: `${w.meta.work} — ${w.meta.workAr}`,
    description: `Lecture bilingue de ${w.meta.work}, ${w.meta.author}. Traduction : ${translationCredit(w.meta)}.`,
  }
}

const LABELS = {
  fr: {
    home: 'Accueil', crumb: 'Fil d’Ariane', library: 'Bibliothèque', works: 'Ouvrages',
    translation: 'Traduction :', pages: 'pages',
    noticeTitle: 'Statut éditorial du texte arabe',
    notice: 'Le texte arabe est issu d’une reconnaissance optique (OCR) relue automatiquement, pas encore validée par la Jamah — il est donné pour consultation, pas comme texte de référence. Le texte français est extrait fidèlement de l’édition traduite.',
    tocs: 'Sections', readPage: 'Lire la page', page: 'p.',
    resume: 'Reprendre la lecture', bookmarks: 'Vos marque-pages', noBookmarks: '', seenCount: 'pages ouvertes',
    start: 'Commencer la lecture',
  },
  ar: {
    home: 'الرئيسية', crumb: 'مسار التنقل', library: 'المكتبة', works: 'المؤلفات',
    translation: 'الترجمة:', pages: 'صفحة',
    noticeTitle: 'الحالة التحريرية للنص العربي',
    notice: 'النص العربي مستخرج بالتعرف الضوئي ولم تُراجعه الجماعة بعد — للاطلاع لا كمرجع. النص الفرنسي مستخرج بأمانة من الطبعة المترجمة.',
    tocs: 'الأقسام', readPage: 'اقرأ الصفحة', page: 'ص.',
    resume: 'مواصلة القراءة', bookmarks: 'علاماتك المرجعية', noBookmarks: '', seenCount: 'صفحات مفتوحة',
    start: 'ابدأ القراءة',
  },
  en: {
    home: 'Home', crumb: 'Breadcrumb', library: 'Library', works: 'Works',
    translation: 'Translation:', pages: 'pages',
    noticeTitle: 'Editorial status of the Arabic text',
    notice: 'The Arabic text comes from optical character recognition, not yet reviewed by the Jamah — provided for consultation, not as a reference text. The French text is faithfully extracted from the translated edition.',
    tocs: 'Sections', readPage: 'Read page', page: 'p.',
    resume: 'Resume reading', bookmarks: 'Your bookmarks', noBookmarks: '', seenCount: 'pages opened',
    start: 'Start reading',
  },
} satisfies Record<string, WorkIndexLabels & Record<string, string>>

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export default async function WorkIndexPage({ params }: Params) {
  const { lang, work } = await params
  const w = getWork(work)
  if (!w || !(await isWorkVisibleNow(w))) notFound()
  const l = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr
  // le titre et l'auteur viennent du registre : certains index générés ne portent pas ces champs
  const { meta } = w
  const { pages } = await w.loadIndex()

  const sections = new Map<string, typeof pages>()
  for (const p of pages) {
    const key = p.section || '—'
    if (!sections.has(key)) sections.set(key, [])
    sections.get(key)!.push(p)
  }
  const entriesBySection = Array.from(sections.entries())
  const isArabic = (text: string) => /[\u0600-\u06ff]/.test(text)

  const workUrl = localePath(lang as 'fr', `bibliotheque/ouvrages/${work}`)

  return (
    <div className="container-page max-w-3xl pb-16">
      <Breadcrumb
        label={l.crumb}
        items={[
          { label: l.home, href: localePath(lang as 'fr', '') },
          { label: l.library, href: localePath(lang as 'fr', 'bibliotheque') },
          { label: l.works, href: localePath(lang as 'fr', 'bibliotheque/ouvrages') },
          { label: meta.work },
        ]}
      />

      <header className="pt-8 text-center">
        <p lang="ar" dir="rtl" className="font-arabic text-3xl font-bold leading-relaxed text-forest-900 md:text-4xl">{meta.workAr}</p>
        <h1 className="mt-2 font-serif text-2xl font-semibold text-ink">{meta.work}</h1>
        <p className="mt-2 text-sm text-ink/80">{meta.author}</p>
        <p className="mt-1 text-sm text-muted">
          {digits(lang, meta.pages)} {l.pages} · {l.translation} {translationCredit(meta)}
        </p>
        <Link href={`${workUrl}/1`} className="mt-5 inline-flex min-h-11 items-center rounded-full border border-forest-700 px-6 text-sm font-semibold text-forest-800 transition-colors hover:bg-forest-700 hover:text-ivory">
          {l.start}
        </Link>
      </header>

      <WorkIndexExtras work={work} workUrl={workUrl} total={meta.pages} lang={lang} labels={l} />

      <details className="mt-6 rounded-2xl border border-ochre/40 bg-ochre-soft/40 px-4 py-3 text-sm">
        <summary className="cursor-pointer py-1 font-medium text-ink">
          {l.noticeTitle}
          {w.notices?.passage?.[lang as 'fr'] && (
            <span className="mt-1 block text-xs font-normal leading-relaxed text-ink/80">{w.notices.passage[lang as 'fr']}</span>
          )}
        </summary>
        <p className="mt-2 leading-relaxed text-ink/80">{w.notices?.index?.[lang as 'fr'] ?? l.notice}</p>
      </details>

      <section className="mt-10">
        <h2 className="font-serif text-xl font-semibold text-ink">{l.tocs}</h2>
        <ol className={`mt-3 grid gap-x-8 ${entriesBySection.every(([, e]) => e.length === 1) ? 'sm:grid-cols-2' : ''}`}>
          {entriesBySection.map(([section, entries]) => {
            const first = entries[0].page
            const last = entries[entries.length - 1].page
            return (
              <li key={section} className="border-b border-line/70 py-1">
                <Link href={`${workUrl}/${first}`} className="group flex min-h-12 items-center justify-between gap-4 py-2">
                  <span
                    lang={isArabic(section) ? 'ar' : undefined}
                    dir={isArabic(section) ? 'rtl' : undefined}
                    className={`min-w-0 text-ink group-hover:text-forest-700 ${isArabic(section) ? 'font-arabic text-xl' : 'font-medium'}`}
                  >
                    {section}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">
                    {l.page} {digits(lang, first)}
                    {last > first ? ` – ${digits(lang, last)}` : ''}
                  </span>
                </Link>
                {entries.length > 1 && (
                  <ol className="flex flex-wrap gap-1.5 pb-3">
                    {entries.map((p) => (
                      <li key={p.page}>
                        <Link
                          href={`${workUrl}/${p.page}`}
                          aria-label={`${l.readPage} ${p.page}`}
                          className="inline-grid size-10 place-items-center rounded-lg border border-line/70 bg-paper text-xs tabular-nums text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800"
                        >
                          {digits(lang, p.page)}
                        </Link>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
