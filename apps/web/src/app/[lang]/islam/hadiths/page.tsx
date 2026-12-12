import type { Metadata } from 'next'
import Link from 'next/link'
import { localePath } from '@/lib/paths'
import indexData from '@/content/hadiths/index.json'

type Params = { params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return [{ lang: 'fr' }, { lang: 'ar' }, { lang: 'en' }]
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Recueils de hadiths', description: 'Lire Sahih al-Bukhari et Sahih Muslim en arabe et français, livre par livre.' }
}

const LABELS = {
  fr: { title: 'Recueils de hadiths', subtitle: 'Lecture en arabe et français, livre par livre', books: 'livres', hadiths: 'hadiths', book: 'Livre' },
  ar: { title: 'كتب الحديث', subtitle: 'بالعربية والفرنسية', books: 'كتاب', hadiths: 'حديث', book: 'كتاب' },
  en: { title: 'Hadith collections', subtitle: 'Read in Arabic and French, book by book', books: 'books', hadiths: 'hadiths', book: 'Book' },
}

export default async function HadithsIndexPage({ params }: Params) {
  const { lang } = await params
  const labels = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr
  const collections = Object.entries(indexData) as Array<[string, (typeof indexData)['bukhari']]>

  return (
    <div className="container-page max-w-4xl pb-16">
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
              <ol className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                {collection.sections.map((section) => (
                  <li key={section.n}>
                    <Link
                      href={localePath(lang as 'fr', `islam/hadiths/${key}/${section.n}`)}
                      className="flex h-10 items-center justify-center rounded-lg border border-line/50 bg-paper/60 text-sm font-medium text-ink transition-colors hover:border-forest-600 hover:bg-forest-50 hover:text-forest-800"
                      title={`${labels.book} ${section.n} — ${section.count} ${labels.hadiths}`}
                    >
                      {section.n}
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
      </div>
    </div>
  )
}
