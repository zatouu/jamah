import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Breadcrumb } from '@/components/breadcrumb'
import { localePath } from '@/lib/paths'
import indexData from '@/content/jawahir/index.json'

type Params = { params: Promise<{ lang: string; page: string }> }

export function generateStaticParams() {
  return indexData.pages.flatMap((p) => [
    { lang: 'fr', page: String(p.page) },
    { lang: 'ar', page: String(p.page) },
    { lang: 'en', page: String(p.page) },
  ])
}

async function loadPage(n: number): Promise<{ page: number; section: string; fr: string; ar: string } | null> {
  try {
    return (await import(`@/content/jawahir/p${String(n).padStart(3, '0')}.json`)).default
  } catch {
    return null
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { page } = await params
  return { title: `Jawāhir al-Maʿānī — p. ${page}`, description: `Page ${page} des extraits de Jawāhir al-Maʿānī, lecture bilingue arabe-français.` }
}

const LABELS = {
  fr: {
    home: 'Accueil', crumb: 'Fil d’Ariane', library: 'Bibliothèque', work: 'Jawāhir al-Maʿānī',
    arabic: 'Texte arabe', french: 'Traduction française', ocrNote: 'texte issu de reconnaissance optique, en cours de relecture',
    prev: 'Page précédente', next: 'Page suivante', allPages: 'Toutes les pages', page: 'page',
  },
  ar: {
    home: 'الرئيسية', crumb: 'مسار التنقل', library: 'المكتبة', work: 'جواهر المعاني',
    arabic: 'النص العربي', french: 'الترجمة الفرنسية', ocrNote: 'نص مستخرج ضوئياً، قيد المراجعة',
    prev: 'الصفحة السابقة', next: 'الصفحة التالية', allPages: 'كل الصفحات', page: 'صفحة',
  },
  en: {
    home: 'Home', crumb: 'Breadcrumb', library: 'Library', work: 'Jawāhir al-Maʿānī',
    arabic: 'Arabic text', french: 'French translation', ocrNote: 'machine-read text, review in progress',
    prev: 'Previous page', next: 'Next page', allPages: 'All pages', page: 'page',
  },
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const digits = (lang: string, n: number) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR_DIGITS[+d]) : String(n))

export default async function JawahirPageView({ params }: Params) {
  const { lang, page } = await params
  const n = Number(page)
  const data = Number.isInteger(n) && n >= 1 && n <= indexData.meta.pages ? await loadPage(n) : null
  if (!data) notFound()
  const l = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr

  return (
    <div className="container-page max-w-3xl pb-16">
      <Breadcrumb
        label={l.crumb}
        items={[
          { label: l.home, href: localePath(lang as 'fr', '') },
          { label: l.library, href: localePath(lang as 'fr', 'bibliotheque') },
          { label: l.work, href: localePath(lang as 'fr', 'bibliotheque/ouvrages/jawahir-al-maani') },
          { label: `${l.page} ${digits(lang as string, n)}` },
        ]}
      />

      <header className="pt-6 text-center">
        <p className="text-xs uppercase tracking-wide text-muted">{data.section}</p>
        <h1 className="mt-1 font-serif text-2xl font-semibold text-ink">
          {l.work} — {l.page} {digits(lang as string, n)}
        </h1>
      </header>

      {data.ar && (
        <section aria-label={l.arabic} className="mt-8">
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
        <section aria-label={l.french} className="mt-8 border-t border-line/50 pt-8">
          <p className="whitespace-pre-line text-[1.05rem] leading-[1.9] text-ink/90">{data.fr}</p>
        </section>
      )}

      <nav className="mt-12 flex items-center justify-between gap-3 border-t border-line/60 pt-6 text-sm">
        {n > 1 ? (
          <Link href={localePath(lang as 'fr', `bibliotheque/ouvrages/jawahir-al-maani/${n - 1}`)} className="rounded-full border border-line px-4 py-1.5 font-medium text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800">
            ← {l.prev}
          </Link>
        ) : (
          <span />
        )}
        <Link href={localePath(lang as 'fr', 'bibliotheque/ouvrages/jawahir-al-maani')} className="text-muted underline-offset-4 hover:underline">
          {l.allPages}
        </Link>
        {n < indexData.meta.pages ? (
          <Link href={localePath(lang as 'fr', `bibliotheque/ouvrages/jawahir-al-maani/${n + 1}`)} className="rounded-full border border-line px-4 py-1.5 font-medium text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800">
            {l.next} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  )
}
