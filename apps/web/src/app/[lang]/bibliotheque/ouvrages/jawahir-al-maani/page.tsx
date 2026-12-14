import type { Metadata } from 'next'
import Link from 'next/link'
import { Breadcrumb } from '@/components/breadcrumb'
import { localePath } from '@/lib/paths'
import indexData from '@/content/jawahir/index.json'

type Params = { params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return [{ lang: 'fr' }, { lang: 'ar' }, { lang: 'en' }]
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Jawāhir al-Maʿānī — extraits traduits',
    description: 'Lecture bilingue des extraits de Jawāhir al-Maʿānī de Sidi Ali Harazem Berrada, traduits par le Pr. Abdelaziz Benabdellah.',
  }
}

const LABELS = {
  fr: {
    home: 'Accueil', crumb: 'Fil d’Ariane', library: 'Bibliothèque', works: 'Ouvrages',
    by: 'de', translator: 'traduction française du Pr.', pages: 'pages',
    noticeTitle: 'Statut éditorial du texte arabe',
    notice: 'Le texte arabe est issu d’une reconnaissance optique (OCR) relue automatiquement, pas encore validée par la Jamah — il est donnée pour consultation, pas comme texte de référence. Le texte français est extrait fidèlement de l’édition traduite.',
    tocs: 'Sections', readPage: 'Lire la page', page: 'p.',
  },
  ar: {
    home: 'الرئيسية', crumb: 'مسار التنقل', library: 'المكتبة', works: 'المؤلفات',
    by: 'لـ', translator: 'الترجمة الفرنسية للأستاذ', pages: 'صفحة',
    noticeTitle: 'الحالة التحريرية للنص العربي',
    notice: 'النص العربي مستخرج بالتعرف الضوئي ولم تُراجعه الجماعة بعد — للاطلاع لا كمرجع. النص الفرنسي مستخرج بأمانة من الطبعة المترجمة.',
    tocs: 'الأقسام', readPage: 'اقرأ الصفحة', page: 'ص.',
  },
  en: {
    home: 'Home', crumb: 'Breadcrumb', library: 'Library', works: 'Works',
    by: 'by', translator: 'French translation by Pr.', pages: 'pages',
    noticeTitle: 'Editorial status of the Arabic text',
    notice: 'The Arabic text comes from optical character recognition, not yet reviewed by the Jamah — provided for consultation, not as a reference text. The French text is faithfully extracted from the translated edition.',
    tocs: 'Sections', readPage: 'Read page', page: 'p.',
  },
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export default async function JawahirIndexPage({ params }: Params) {
  const { lang } = await params
  const l = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr
  const { meta, pages } = indexData

  const sections = new Map<string, typeof pages>()
  for (const p of pages) {
    const key = p.section || '—'
    if (!sections.has(key)) sections.set(key, [])
    sections.get(key)!.push(p)
  }

  return (
    <div className="container-page max-w-3xl pb-16">
      <Breadcrumb
        label={l.crumb}
        items={[
          { label: l.home, href: localePath(lang as 'fr', '') },
          { label: l.library, href: localePath(lang as 'fr', 'bibliotheque') },
          { label: l.works },
        ]}
      />

      <header className="pt-8 text-center">
        <p lang="ar" dir="rtl" className="font-display text-3xl text-forest-900 md:text-4xl">{meta.workAr}</p>
        <h1 className="mt-2 font-serif text-2xl font-semibold text-ink">{meta.work} — extraits</h1>
        <p className="mt-2 text-sm text-muted">
          {l.by} {meta.author} · {l.translator} {meta.translator} · {digits(lang as string, meta.pages)} {l.pages}
        </p>
      </header>

      <div className="mt-6 rounded-panel border border-ochre/40 bg-ochre-soft/40 p-4">
        <p className="text-sm font-medium text-ink">{l.noticeTitle}</p>
        <p className="mt-1 text-sm leading-relaxed text-ink/80">{l.notice}</p>
      </div>

      {Array.from(sections.entries()).map(([section, entries]) => (
        <section key={section} className="mt-8">
          <h2 className="font-serif text-lg font-semibold text-ink">{section}</h2>
          <ol className="mt-3 flex flex-wrap gap-1.5">
            {entries.map((p) => (
              <li key={p.page}>
                <Link
                  href={localePath(lang as 'fr', `bibliotheque/ouvrages/jawahir-al-maani/${p.page}`)}
                  aria-label={`${l.readPage} ${p.page}`}
                  className="inline-grid min-w-10 place-items-center rounded-lg border border-line/60 bg-paper/60 px-2 py-1.5 text-xs tabular-nums text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800"
                >
                  {digits(lang as string, p.page)}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
