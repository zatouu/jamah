import type { Metadata } from 'next'
import { localePath } from '@/lib/paths'
import indexData from '@/content/quran/index.json'
import { SURAH_NAME_MEANINGS_FR } from '@/content/surah-names-fr'
import { Breadcrumb } from '@/components/breadcrumb'
import { QuranReadingStatus } from '@/components/quran-reading-status'
import { QuranIndex } from '@/components/quran-index'

type Params = { params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return [{ lang: 'fr' }, { lang: 'ar' }, { lang: 'en' }]
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Le Coran — les 114 sourates', description: 'Lire le Coran en arabe, français et translittération : les 114 sourates.' }
}

const LABELS = {
  fr: { home: 'Accueil', crumb: 'Fil d’Ariane', title: 'Le Coran', subtitle: '114 sourates — lecture en arabe, français et translittération', verses: 'versets', meccan: 'mecquoise', medinan: 'médinoise' },
  ar: { home: 'الرئيسية', crumb: 'مسار التنقل', title: 'القرآن الكريم', subtitle: '١١٤ سورة — بالعربية والفرنسية والنطق', verses: 'آية', meccan: 'مكية', medinan: 'مدنية' },
  en: { home: 'Home', crumb: 'Breadcrumb', title: 'The Quran', subtitle: '114 surahs — read in Arabic, English and transliteration', verses: 'verses', meccan: 'Meccan', medinan: 'Medinan' },
}

export default async function CoranIndexPage({ params }: Params) {
  const { lang } = await params
  const labels = LABELS[lang as keyof typeof LABELS] ?? LABELS.fr

  return (
    <div className="container-page max-w-5xl pb-16">
      <Breadcrumb
        label={labels.crumb}
        items={[{ label: labels.home, href: localePath(lang as 'fr', '') }, { label: labels.title }]}
      />

      <header className="pt-8 text-center">
        <h1 className="font-serif text-3xl font-semibold text-ink">{labels.title}</h1>
        <p className="mt-2 text-sm text-muted">{labels.subtitle}</p>
      </header>

      <QuranReadingStatus lang={lang as 'fr' | 'ar' | 'en'} />

      <QuranIndex
        lang={lang as 'fr' | 'ar' | 'en'}
        surahs={indexData.map((surah) => ({
          surah: surah.surah,
          name: surah.nameFr,
          nameAr: surah.nameAr.replace(/^سُورَةُ\s*/, ''),
          meaning: lang === 'ar' ? undefined : lang === 'en' ? surah.nameMeaningEn : SURAH_NAME_MEANINGS_FR[surah.surah],
          details: `${surah.verseCount} ${labels.verses} · ${surah.revelation === 'Meccan' ? labels.meccan : labels.medinan}`,
        }))}
      />
    </div>
  )
}
