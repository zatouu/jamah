import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { QuranReader, type SurahHeading } from '@/components/quran-reader'
import { JuzCompletion } from '@/components/juz-completion'
import { Breadcrumb } from '@/components/breadcrumb'
import { hifzLabels } from '@/lib/hifz/labels'
import { localePath } from '@/lib/paths'
import juzData from '@/content/quran/juz.json'

type Params = { params: Promise<{ lang: string; juz: string }> }

export function generateStaticParams() {
  return juzData.flatMap((j) => [
    { lang: 'fr', juz: String(j.juz) },
    { lang: 'ar', juz: String(j.juz) },
    { lang: 'en', juz: String(j.juz) },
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
  const { juz } = await params
  const entry = juzData.find((j) => j.juz === Number(juz))
  if (!entry) return {}
  return { title: `Juz ${entry.juz} — ${entry.nameAr}`, description: `Lecture continue du juz ${entry.juz} : arabe, français, translittération.` }
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d])

export default async function JuzPage({ params }: Params) {
  const { lang, juz } = await params
  const n = Number(juz)
  const entry = Number.isInteger(n) && n >= 1 && n <= 30 ? juzData.find((j) => j.juz === n) : null
  if (!entry) notFound()

  // assemble le passage continu : tous les versets du juz dans l'ordre,
  // chacun portant sa sourate pour les en-tetes de frontiere et l'audio
  const verses: { surah: number; n: number; ar: string; fr: string; en: string; tr: string; juz: number }[] = []
  const headings: Record<number, SurahHeading> = {}
  for (const surahNumber of entry.surahs) {
    const data = await loadSurah(surahNumber)
    if (!data) notFound()
    headings[surahNumber] = {
      fr: data.nameFr,
      ar: data.nameAr,
      verseCount: data.verseCount,
      revelation: data.revelation,
      bismillah: data.bismillah,
    }
    for (const v of data.verses) {
      if (v.juz !== n) continue
      verses.push({ surah: surahNumber, n: v.n, ar: v.ar, fr: v.fr, en: v.en, tr: v.tr, juz: v.juz })
    }
  }

  const labels = {
    fr: {
      arabic: 'Arabe', french: 'Français', transliteration: 'Translittération', verses: 'versets', meccan: 'Mecquoise', medinan: 'Médinoise', settings: 'Affichage et voix', jump: 'Aller à la sourate',
      tr: 'Bismillaahir Rahmaanir Raheem', fr: 'Au nom d’Allah, le Tout Miséricordieux, le Très Miséricordieux.',
      en: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
      home: 'Accueil', crumb: 'Fil d’Ariane', quran: 'Le Coran', juzWord: 'Juz',
      prev: 'Juz précédent', next: 'Juz suivant', allJuz: 'Tous les ajza', listenJuz: 'Écouter le juz',
    },
    ar: {
      arabic: 'العربية', french: 'الفرنسية', transliteration: 'النطق', verses: 'آية', meccan: 'مكية', medinan: 'مدنية', settings: 'العرض والصوت', jump: 'الانتقال إلى السورة',
      tr: 'Bismillaahir Rahmaanir Raheem', fr: 'Au nom d’Allah, le Tout Miséricordieux, le Très Miséricordieux.',
      en: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
      home: 'الرئيسية', crumb: 'مسار التنقل', quran: 'القرآن', juzWord: 'الجزء',
      prev: 'الجزء السابق', next: 'الجزء التالي', allJuz: 'كل الأجزاء', listenJuz: 'استمع إلى الجزء',
    },
    en: {
      arabic: 'Arabic', french: 'English', transliteration: 'Transliteration', verses: 'verses', meccan: 'Meccan', medinan: 'Medinan', settings: 'Display and voice', jump: 'Go to surah',
      tr: 'Bismillaahir Rahmaanir Raheem', fr: 'Au nom d’Allah, le Tout Miséricordieux, le Très Miséricordieux.',
      en: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
      home: 'Home', crumb: 'Breadcrumb', quran: 'The Quran', juzWord: 'Juz',
      prev: 'Previous juz', next: 'Next juz', allJuz: 'All ajza', listenJuz: 'Listen to the juz',
    },
  }[lang as 'fr' | 'ar' | 'en'] ?? {
    arabic: 'Arabe', french: 'Français', transliteration: 'Translittération', verses: 'versets', meccan: 'Mecquoise', medinan: 'Médinoise', settings: 'Affichage et voix', jump: 'Aller à la sourate',
    tr: 'Bismillaahir Rahmaanir Raheem', fr: 'Au nom d’Allah, le Tout Miséricordieux, le Très Miséricordieux.',
    en: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
    home: 'Accueil', crumb: 'Fil d’Ariane', quran: 'Le Coran', juzWord: 'Juz',
    prev: 'Juz précédent', next: 'Juz suivant', allJuz: 'Tous les ajza', listenJuz: 'Écouter le juz',
  }
  const translationLang = lang === 'en' ? 'en' : 'fr'
  const juzTitle = lang === 'ar' ? `${labels.juzWord} ${toArabicDigits(n)}` : `${labels.juzWord} ${n}`

  return (
    <div className="container-page max-w-3xl pb-16">
      <Breadcrumb
        label={labels.crumb}
        items={[
          { label: labels.home, href: localePath(lang as 'fr', '') },
          { label: labels.quran, href: localePath(lang as 'fr', 'islam/coran') },
          { label: juzTitle },
        ]}
      />

      <header className="mt-8 text-center">
        <h1 className="font-serif text-3xl font-semibold text-ink md:text-4xl">{juzTitle}</h1>
        <p lang="ar" dir="rtl" className="mt-2 font-display text-xl text-forest-900">
          {entry.nameAr}
        </p>
        <p className="mt-1 text-sm text-muted">
          {entry.verseCount} {labels.verses}
        </p>
        <div className="mt-4">
          <JuzCompletion juz={n} lang={lang as 'fr' | 'ar' | 'en'} />
        </div>
        {entry.surahs.length > 1 && (
          <nav aria-label={labels.jump} className="-mx-4 mt-5 overflow-x-auto px-4 pb-3">
            <ol className="mx-auto flex w-max gap-2">
              {entry.surahs.map((id) => (
                <li key={id}>
                  <a
                    href={`#s${id}v${id === entry.startSurah ? entry.startVerse : 1}`}
                    className="inline-flex min-h-10 items-center rounded-full border border-line bg-paper px-3.5 text-sm text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800"
                  >
                    {id}. {lang === 'ar' ? headings[id].ar.replace(/^سُورَةُ\s*/, '') : headings[id].fr}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}
      </header>

      <QuranReader
        surah={entry.startSurah}
        hifz={hifzLabels(lang as 'fr')}
        nameFr={juzTitle}
        nameAr={entry.nameAr}
        revelation=""
        verseCount={entry.verseCount}
        bismillah={null}
        verses={verses}
        translationLang={translationLang}
        labels={labels}
        surahHeadings={headings}
        hideHeader
        bookmarkContext={{ kind: 'juz', id: n }}
        listenLabel={(labels as { listenJuz?: string }).listenJuz}
      />

      <nav className="mt-12 flex items-center justify-between gap-3 border-t border-line/60 pt-6 text-sm">
        {n > 1 ? (
          <Link href={localePath(lang as 'fr', `islam/coran/juz/${n - 1}`)} className="rounded-full border border-line px-4 py-1.5 font-medium text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800">
            ← {labels.prev}
          </Link>
        ) : (
          <span />
        )}
        <Link href={`${localePath(lang as 'fr', 'islam/coran')}#ajza`} className="text-muted underline-offset-4 hover:underline">
          {labels.allJuz}
        </Link>
        {n < 30 ? (
          <Link href={localePath(lang as 'fr', `islam/coran/juz/${n + 1}`)} className="rounded-full border border-line px-4 py-1.5 font-medium text-ink/80 transition-colors hover:border-forest-600 hover:text-forest-800">
            {labels.next} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  )
}
