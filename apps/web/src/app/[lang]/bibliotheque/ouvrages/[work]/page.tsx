import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Breadcrumb } from '@/components/breadcrumb'
import { localePath } from '@/lib/paths'
import { getWork, works } from '@/content/works'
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
    title: `${w.meta.work} — extraits traduits`,
    description: `Lecture bilingue des extraits de ${w.meta.work} de ${w.meta.author}, traduits par le Pr. ${w.meta.translator}.`,
  }
}

const LABELS = {
  fr: {
    home: 'Accueil', crumb: 'Fil d’Ariane', library: 'Bibliothèque', works: 'Ouvrages',
    by: 'de', translator: 'traduction française du Pr.', pages: 'pages',
    noticeTitle: 'Statut éditorial du texte arabe',
    notice: 'Le texte arabe est issu d’une reconnaissance optique (OCR) relue automatiquement, pas encore validée par la Jamah — il est donné pour consultation, pas comme texte de référence. Le texte français est extrait fidèlement de l’édition traduite.',
    tocs: 'Sections', readPage: 'Lire la page', page: 'p.',
    resume: 'Reprendre la lecture', bookmarks: 'Vos marque-pages', noBookmarks: '', seenCount: 'pages ouvertes',
    start: 'Commencer la lecture',
  },
  ar: {
    home: 'الرئيسية', crumb: 'مسار التنقل', library: 'المكتبة', works: 'المؤلفات',
    by: 'لـ', translator: 'الترجمة الفرنسية للأستاذ', pages: 'صفحة',
    noticeTitle: 'الحالة التحريرية للنص العربي',
    notice: 'النص العربي مستخرج بالتعرف الضوئي ولم تُراجعه الجماعة بعد — للاطلاع لا كمرجع. النص الفرنسي مستخرج بأمانة من الطبعة المترجمة.',
    tocs: 'الأقسام', readPage: 'اقرأ الصفحة', page: 'ص.',
    resume: 'مواصلة القراءة', bookmarks: 'علاماتك المرجعية', noBookmarks: '', seenCount: 'صفحات مفتوحة',
    start: 'ابدأ القراءة',
  },
  en: {
    home: 'Home', crumb: 'Breadcrumb', library: 'Library', works: 'Works',
    by: 'by', translator: 'French translation by Pr.', pages: 'pages',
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
  const { meta, pages } = await w.loadIndex()

  const sections = new Map<string, typeof pages>()
  for (const p of pages) {
    const key = p.section || '—'
    if (!sections.has(key)) sections.set(key, [])
    sections.get(key)!.push(p)
  }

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
        <p lang="ar" dir="rtl" className="font-display text-3xl text-forest-900 md:text-4xl">{meta.workAr}</p>
        <h1 className="mt-2 font-serif text-2xl font-semibold text-ink">{meta.work} — extraits</h1>
        <p className="mt-2 text-sm text-muted">
          {l.by} {meta.author} · {w.notices?.translator?.[lang as 'fr'] ?? l.translator} {meta.translator} · {digits(lang, meta.pages)} {l.pages}
        </p>
      </header>

      <div className="mt-6 rounded-panel border border-ochre/40 bg-ochre-soft/40 p-4">
        <p className="text-sm font-medium text-ink">{l.noticeTitle}</p>
        <p className="mt-1 text-sm leading-relaxed text-ink/80">{w.notices?.index?.[lang as 'fr'] ?? l.notice}</p>
      </div>

      <WorkIndexExtras work={work} workUrl={workUrl} total={meta.pages} lang={lang} labels={l} />

      <div className="mt-6 text-center">
        <Link href={`${workUrl}/1`} className="inline-flex items-center gap-2 rounded-full border border-forest-700 px-5 py-2 text-sm font-semibold text-forest-800 transition-colors hover:bg-forest-700 hover:text-white">
          {l.start}
        </Link>
      </div>

      {Array.from(sections.entries()).map(([section, entries]) => (
        <section key={section} className="mt-8">
          <h2 className="font-serif text-lg font-semibold text-ink">{section}</h2>
          <ol className="mt-3 flex flex-wrap gap-1.5">
            {entries.map((p) => (
              <li key={p.page}>
                <Link
                  href={`${workUrl}/${p.page}`}
                  aria-label={`${l.readPage} ${p.page}`}
                  className="inline-grid min-w-10 place-items-center rounded-lg border border-line/60 bg-paper/60 px-2 py-1.5 text-xs tabular-nums text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800"
                >
                  {digits(lang, p.page)}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
