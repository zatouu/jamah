import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { QuranReader } from '@/components/quran-reader'
import { Breadcrumb } from '@/components/breadcrumb'
import { hifzLabels } from '@/lib/hifz/labels'
import { localePath } from '@/lib/paths'
import Link from 'next/link'
import indexData from '@/content/quran/index.json'
import { SURAH_NAME_MEANINGS_FR } from '@/content/surah-names-fr'

type Params = { params: Promise<{ lang: string; surah: string }> }

export function generateStaticParams() {
  return indexData.flatMap((s) => [
    { lang: 'fr', surah: String(s.surah) },
    { lang: 'ar', surah: String(s.surah) },
    { lang: 'en', surah: String(s.surah) },
  ])
}

async function loadSurah(n: number) {
  try {
    return (await import(`@/content/quran/surah-${n}.json`)).default
  } catch {
    return null
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { surah } = await params
  const data = await loadSurah(Number(surah))
  if (!data) return {}
  return { title: `Coran ${data.surah} — ${data.nameFr}`, description: `Lecture de la sourate ${data.nameFr} : arabe, français, translittération.` }
}

export default async function SurahPage({ params }: Params) {
  const { lang, surah } = await params
  const n = Number(surah)
  const data = Number.isInteger(n) && n >= 1 && n <= 114 ? await loadSurah(n) : null
  if (!data) notFound()

  const bismillahText = {
    tr: 'Bismillaahir Rahmaanir Raheem',
    fr: 'Au nom d’Allah, le Tout Miséricordieux, le Très Miséricordieux.',
    en: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
  }
  const labels = {
    fr: { arabic: 'Arabe', french: 'Français', transliteration: 'Translittération', verses: 'versets', back: 'Toutes les sourates', quran: 'Le Coran', home: 'Accueil', crumb: 'Fil d’Ariane', ...bismillahText },
    ar: { arabic: 'العربية', french: 'الفرنسية', transliteration: 'النطق', verses: 'آية', back: 'كل السور', quran: 'القرآن', home: 'الرئيسية', crumb: 'مسار التنقل', ...bismillahText },
    en: { arabic: 'Arabic', french: 'English', transliteration: 'Transliteration', verses: 'verses', back: 'All surahs', quran: 'The Quran', home: 'Home', crumb: 'Breadcrumb', ...bismillahText },
  }[lang as 'fr' | 'ar' | 'en'] ?? { arabic: 'Arabe', french: 'Français', transliteration: 'Translittération', verses: 'versets', back: 'Toutes les sourates', quran: 'Le Coran', home: 'Accueil', ...bismillahText }
  const translationLang = lang === 'en' ? 'en' : 'fr'
  // sens du nom : couche éditoriale française validable, anglaise fournie par la source ;
  // inutile en arabe — le nom y est déjà compréhensible
  const nameMeaning = lang === 'en' ? (data as { nameMeaningEn?: string }).nameMeaningEn : lang === 'ar' ? undefined : SURAH_NAME_MEANINGS_FR[n]

  return (
    <div className="container-page max-w-3xl pb-16">
      <Breadcrumb
        label={labels.crumb}
        items={[
          { label: labels.home, href: localePath(lang as 'fr', '') },
          { label: labels.quran, href: localePath(lang as 'fr', 'islam/coran') },
          { label: `${data.surah}. ${data.nameFr}` },
        ]}
      />
      <div className="mt-3 flex justify-end">
        <Link
          href={`${localePath(lang as 'fr', 'memorisation')}?surah=${data.surah}`}
          className="rounded-full border border-ochre/60 bg-ochre-soft/60 px-4 py-1.5 text-sm font-medium text-ochre transition-colors hover:bg-ochre-soft"
        >
          {hifzLabels(lang as 'fr').memorizeThis}
        </Link>
      </div>
      <QuranReader
        surah={data.surah}
        hifz={hifzLabels(lang as 'fr')}
        nameFr={data.nameFr}
        nameAr={data.nameAr}
        nameMeaning={nameMeaning}
        revelation={data.revelation}
        verseCount={data.verseCount}
        bismillah={data.bismillah}
        verses={data.verses}
        translationLang={translationLang}
        labels={labels}
        bookmarkContext={{ kind: 'surah', id: data.surah }}
      />
    </div>
  )
}
