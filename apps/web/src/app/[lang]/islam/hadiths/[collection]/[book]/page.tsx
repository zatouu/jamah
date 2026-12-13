import type { Metadata } from 'next'
import { Breadcrumb } from '@/components/breadcrumb'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { HadithReader } from '@/components/hadith-reader'
import { localePath } from '@/lib/paths'
import indexData from '@/content/hadiths/index.json'
import { HADITH_BOOK_NAMES } from '@/content/hadith-book-names'

type Params = { params: Promise<{ lang: string; collection: string; book: string }> }
type CollectionKey = keyof typeof indexData

export function generateStaticParams() {
  return (Object.keys(indexData) as CollectionKey[]).flatMap((collection) =>
    indexData[collection].sections.flatMap((section) => [
      { lang: 'fr', collection, book: String(section.n) },
      { lang: 'ar', collection, book: String(section.n) },
      { lang: 'en', collection, book: String(section.n) },
    ])
  )
}

async function loadBook(collection: string, book: number) {
  try {
    return (await import(`@/content/hadiths/${collection}-${book}.json`)).default
  } catch {
    return null
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { collection, book } = await params
  const data = await loadBook(collection, Number(book))
  if (!data) return {}
  return {
    title: `${data.nameFr} — Livre ${data.section}`,
    description: `Lecture des hadiths du livre ${data.section} de ${data.nameFr} : arabe et français.`,
  }
}

const LABELS = {
  fr: { home: 'Accueil', crumb: 'Fil d’Ariane', arabic: 'Arabe', french: 'Français', hadiths: 'hadiths', book: 'Livre', back: 'Tous les recueils', hadithsTitle: 'Recueils de hadiths' },
  ar: { home: 'الرئيسية', crumb: 'مسار التنقل', arabic: 'العربية', french: 'الفرنسية', hadiths: 'حديث', book: 'كتاب', back: 'كل الكتب', hadithsTitle: 'كتب الحديث' },
  en: { home: 'Home', crumb: 'Breadcrumb', arabic: 'Arabic', french: 'English', hadiths: 'hadiths', book: 'Book', back: 'All collections', hadithsTitle: 'Hadith collections' },
}

export default async function HadithBookPage({ params }: Params) {
  const { lang, collection, book } = await params
  const n = Number(book)
  const valid = collection in indexData && Number.isInteger(n)
  const data = valid ? await loadBook(collection, n) : null
  if (!data) notFound()

  const labels = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr
  // nom du livre : arabe et français de la couche éditoriale (brouillon à valider),
  // anglais des métadonnées de la source
  const editorial = HADITH_BOOK_NAMES[collection]?.[n]
  const sectionMeta = valid ? (indexData[collection as CollectionKey].sections.find((sec) => sec.n === n) as { nameEn?: string } | undefined) : undefined
  const bookName = lang === 'ar' ? editorial?.[1] : lang === 'en' ? sectionMeta?.nameEn : editorial?.[0]

  return (
    <div className="container-page max-w-3xl pb-16">
      <Breadcrumb
        label={labels.crumb}
        items={[
          { label: labels.home, href: localePath(lang as 'fr', '') },
          { label: labels.hadithsTitle, href: localePath(lang as 'fr', 'islam/hadiths') },
          { label: bookName ? `${labels.book} ${n} — ${bookName}` : `${labels.book} ${n}` },
        ]}
      />
      <HadithReader
        collection={data.collection}
        section={data.section}
        nameFr={data.nameFr}
        nameAr={data.nameAr}
        hadiths={data.hadiths}
        bookName={bookName}
        translationLang={lang === 'en' ? 'en' : 'fr'}
        labels={labels}
      />
    </div>
  )
}
