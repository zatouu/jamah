import type { Metadata } from 'next'
import Link from 'next/link'
import { Breadcrumb } from '@/components/breadcrumb'
import { localePath } from '@/lib/paths'
import { getVisibleWorks } from '@/lib/works-visibility'

type Params = { params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return [{ lang: 'fr' }, { lang: 'ar' }, { lang: 'en' }]
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Ouvrages — lecture en ligne',
    description: 'Les ouvrages du chemin en lecture bilingue : texte arabe et traduction française, avec reprise de lecture et marque-pages.',
  }
}

const LABELS = {
  fr: {
    home: 'Accueil', crumb: 'Fil d’Ariane', library: 'Bibliothèque', works: 'Ouvrages',
    title: 'Ouvrages en lecture',
    intro: 'Les textes du chemin en lecture bilingue — l’arabe en regard de la traduction française, avec reprise automatique là où vous vous êtes arrêté et marque-pages.',
    by: 'de', translator: 'traduction du Pr.', pages: 'pages', read: 'Ouvrir l’ouvrage',
    excerpts: 'extraits traduits',
  },
  ar: {
    home: 'الرئيسية', crumb: 'مسار التنقل', library: 'المكتبة', works: 'المؤلفات',
    title: 'المؤلفات للقراءة',
    intro: 'نصوص الطريق بقراءة ثنائية — العربية في مقابل الترجمة الفرنسية، مع استئناف تلقائي حيث توقفت وعلامات مرجعية.',
    by: 'لـ', translator: 'ترجمة الأستاذ', pages: 'صفحة', read: 'افتح الكتاب',
    excerpts: 'مقتطفات مترجمة',
  },
  en: {
    home: 'Home', crumb: 'Breadcrumb', library: 'Library', works: 'Works',
    title: 'Works in reading',
    intro: 'The texts of the path in bilingual reading — Arabic facing the French translation, with automatic resume where you left off and bookmarks.',
    by: 'by', translator: 'translated by Pr.', pages: 'pages', read: 'Open the work',
    excerpts: 'translated excerpts',
  },
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export default async function OuvragesCatalogPage({ params }: Params) {
  const { lang } = await params
  const l = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr
  const visibleWorks = await getVisibleWorks()

  return (
    <div className="container-page max-w-4xl pb-16">
      <Breadcrumb
        label={l.crumb}
        items={[
          { label: l.home, href: localePath(lang as 'fr', '') },
          { label: l.library, href: localePath(lang as 'fr', 'bibliotheque') },
          { label: l.works },
        ]}
      />

      <header className="pt-8">
        <h1 className="font-serif text-3xl font-semibold text-ink">{l.title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{l.intro}</p>
      </header>

      <ol className="mt-8 space-y-4">
        {visibleWorks.map((w) => (
          <li key={w.slug}>
            <Link
              href={localePath(lang as 'fr', `bibliotheque/ouvrages/${w.slug}`)}
              className="group grid gap-4 rounded-panel border border-line/60 bg-paper/70 p-5 transition-colors hover:border-forest-600 sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:items-center sm:gap-5"
            >
              <div className="grid size-16 place-items-center rounded-xl bg-forest-700/10 text-forest-800" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-8">
                  <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" strokeLinejoin="round" />
                  <path d="M4 19a2 2 0 0 1 2-2h13" strokeLinejoin="round" />
                  <path d="M9 7h7M9 11h5" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <h2 className="font-serif text-lg font-semibold text-ink group-hover:text-forest-800">{w.meta.work}</h2>
                  <p lang="ar" dir="rtl" className="font-display text-lg text-forest-900">{w.meta.workAr}</p>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {l.by} {w.meta.author} · {l.translator} {w.meta.translator}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {digits(lang, w.meta.pages)} {l.pages} — {l.excerpts}
                </p>
              </div>
              <span className="inline-flex min-h-11 items-center justify-self-start rounded-full border border-line px-4 py-1.5 text-sm font-medium text-ink/80 transition-colors group-hover:border-forest-600 group-hover:text-forest-800 sm:justify-self-end">
                {l.read}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}
