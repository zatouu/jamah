import type { Metadata } from 'next'
import Link from 'next/link'
import { localePath } from '@/lib/paths'
import indexData from '@/content/hadiths/index.json'
import { HADITH_BOOK_NAMES } from '@/content/hadith-book-names'
import { Breadcrumb } from '@/components/breadcrumb'

type Params = { params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return [{ lang: 'fr' }, { lang: 'ar' }, { lang: 'en' }]
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Recueils de hadiths', description: 'Lire Sahih al-Bukhari et Sahih Muslim en arabe et français, livre par livre.' }
}

const LABELS = {
  fr: { home: 'Accueil', crumb: 'Fil d’Ariane', title: 'Recueils de hadiths', subtitle: 'Lecture en arabe et français, livre par livre', books: 'livres', hadiths: 'hadiths', book: 'Livre' },
  ar: { home: 'الرئيسية', crumb: 'مسار التنقل', title: 'كتب الحديث', subtitle: 'بالعربية والفرنسية', books: 'كتاب', hadiths: 'حديث', book: 'كتاب' },
  en: { home: 'Home', crumb: 'Breadcrumb', title: 'Hadith collections', subtitle: 'Read in Arabic and French, book by book', books: 'books', hadiths: 'hadiths', book: 'Book' },
}

export default async function HadithsIndexPage({ params }: Params) {
  const { lang } = await params
  const labels = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr
  const collections = Object.entries(indexData) as Array<[string, (typeof indexData)['bukhari']]>

  return (
    <div className="container-page max-w-4xl pb-16">
      <Breadcrumb
        label={labels.crumb}
        items={[{ label: labels.home, href: localePath(lang as 'fr', '') }, { label: labels.title }]}
      />

      <header className="pt-8 text-center">
        <h1 className="font-serif text-3xl font-semibold text-ink">{labels.title}</h1>
        <p className="mt-2 text-sm text-muted">{labels.subtitle}</p>
      </header>

      <div className="mt-8 space-y-10">
        {collections.map(([key, collection]) => {
          const total = collection.sections.reduce((sum, s) => sum + s.count, 0)
          return (
            <section key={key} aria-labelledby={`col-${key}`}>
              <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-2">
                <h2 id={`col-${key}`} className="font-serif text-xl font-semibold text-ink">
                  {collection.nameFr}
                  <span lang="ar" dir="rtl" className="ms-3 font-arabic text-lg text-ink/70">
                    {collection.nameAr}
                  </span>
                </h2>
                <p className="text-xs text-muted">
                  {collection.sections.length} {labels.books} · {total.toLocaleString('fr')} {labels.hadiths}
                </p>
              </header>
              <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {collection.sections.map((section) => {
                  const editorial = HADITH_BOOK_NAMES[key]?.[section.n]
                  const bookName = lang === 'ar' ? editorial?.[1] : lang === 'en' ? (section as { nameEn?: string }).nameEn : editorial?.[0]
                  return (
                    <li key={section.n}>
                      <Link
                        href={localePath(lang as 'fr', `islam/hadiths/${key}/${section.n}`)}
                        className="flex items-center gap-2.5 rounded-lg border border-line/50 bg-paper/60 px-3 py-2 transition-colors hover:border-forest-600 hover:bg-forest-50"
                        title={`${labels.book} ${section.n} — ${section.count} ${labels.hadiths}`}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-800 text-xs font-semibold text-ivory">
                          {section.n}
                        </span>
                        <span lang={lang === 'ar' ? 'ar' : undefined} dir={lang === 'ar' ? 'rtl' : undefined} className={`min-w-0 flex-1 truncate text-sm text-ink group-hover:text-forest-800${lang === 'ar' ? ' font-arabic' : ''}`}>
                          {bookName ?? `${labels.book} ${section.n}`}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ol>
            </section>
          )
        })}
      </div>
    </div>
  )
}
