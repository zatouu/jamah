import type { Metadata } from 'next'
import Link from 'next/link'
import { Breadcrumb } from '@/components/breadcrumb'
import { localePath } from '@/lib/paths'
import { groupWorks, translationCredit } from '@/content/works'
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
    translation: 'Traduction :', pages: 'pages',
    groups: { treatises: 'Livres de la voie', poetry: 'Poésie de Cheikh Ibrâhîm Niass', prayers: 'Invocations', texts: 'Lettres et récits' },
  },
  ar: {
    home: 'الرئيسية', crumb: 'مسار التنقل', library: 'المكتبة', works: 'المؤلفات',
    title: 'المؤلفات للقراءة',
    intro: 'نصوص الطريق بقراءة ثنائية — العربية في مقابل الترجمة الفرنسية، مع استئناف تلقائي حيث توقفت وعلامات مرجعية.',
    translation: 'الترجمة:', pages: 'صفحة',
    groups: { treatises: 'كتب الطريقة', poetry: 'شعر الشيخ إبراهيم نياس', prayers: 'الأدعية', texts: 'رسائل وأخبار' },
  },
  en: {
    home: 'Home', crumb: 'Breadcrumb', library: 'Library', works: 'Works',
    title: 'Works in reading',
    intro: 'The texts of the path in bilingual reading — Arabic facing the French translation, with automatic resume where you left off and bookmarks.',
    translation: 'Translation:', pages: 'pages',
    groups: { treatises: 'Books of the path', poetry: 'Poetry of Cheikh Ibrâhîm Niass', prayers: 'Invocations', texts: 'Letters and accounts' },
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

      {groupWorks(visibleWorks).map(({ group, works }) => (
        <section key={group} className="mt-10">
          <h2 className="font-serif text-xl font-semibold text-ink">{l.groups[group]}</h2>
          <ol className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {works.map((w) => (
              <li key={w.slug}>
                <Link href={localePath(lang as 'fr', `bibliotheque/ouvrages/${w.slug}`)} className="group flex h-full gap-4">
                  <span
                    lang="ar"
                    dir="rtl"
                    className="grid h-32 w-24 shrink-0 place-items-center rounded-md border-s-4 border-ochre bg-forest-800 p-2 text-center font-arabic text-base leading-relaxed text-ivory transition-colors group-hover:bg-forest-700"
                  >
                    {w.meta.workAr.split(/ (?:في مدح|بمدح|إلى) /)[0]}
                  </span>
                  <span className="min-w-0 flex-1 self-center">
                    <span className="block font-serif text-lg font-semibold leading-snug text-ink group-hover:text-forest-700">{w.meta.work}</span>
                    {group !== 'poetry' && <span className="mt-1 block text-sm text-ink/80">{w.meta.author}</span>}
                    <span className="mt-1.5 block text-xs leading-relaxed text-muted">
                      {digits(lang, w.meta.pages)} {l.pages}
                      <br />
                      {l.translation} {translationCredit(w.meta)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
