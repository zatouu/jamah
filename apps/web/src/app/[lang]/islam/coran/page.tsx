import type { Metadata } from 'next'
import Link from 'next/link'
import { localePath } from '@/lib/paths'
import indexData from '@/content/quran/index.json'
import juzData from '@/content/quran/juz.json'
import { SURAH_NAME_MEANINGS_FR } from '@/content/surah-names-fr'
import { Breadcrumb } from '@/components/breadcrumb'

type Params = { params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return [{ lang: 'fr' }, { lang: 'ar' }, { lang: 'en' }]
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Le Coran — les 114 sourates', description: 'Lire le Coran en arabe, français et translittération : les 114 sourates.' }
}

const LABELS = {
  fr: { home: 'Accueil', crumb: 'Fil d’Ariane', title: 'Le Coran', subtitle: '114 sourates — lecture en arabe, français et translittération', verses: 'versets', meccan: 'mecquoise', medinan: 'médinoise', byJuz: 'Lecture par juz', byJuzSub: 'les 30 ajza en lecture continue — un objectif par jour' },
  ar: { home: 'الرئيسية', crumb: 'مسار التنقل', title: 'القرآن الكريم', subtitle: '١١٤ سورة — بالعربية والفرنسية والنطق', verses: 'آية', meccan: 'مكية', medinan: 'مدنية', byJuz: 'القراءة بالأجزاء', byJuzSub: 'الأجزاء الثلاثون قراءة متصلة — هدف في كل يوم' },
  en: { home: 'Home', crumb: 'Breadcrumb', title: 'The Quran', subtitle: '114 surahs — read in Arabic, French and transliteration', verses: 'verses', meccan: 'Meccan', medinan: 'Medinan', byJuz: 'Read by juz', byJuzSub: 'the 30 ajza in continuous reading — one goal a day' },
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d])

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

      <section id="ajza" className="mt-10 scroll-mt-24">
        <h2 className="text-center font-serif text-xl font-semibold text-ink">{labels.byJuz}</h2>
        <p className="mt-1 text-center text-sm text-muted">{labels.byJuzSub}</p>
        <ol className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
          {juzData.map((j) => (
            <li key={j.juz}>
              <Link
                href={localePath(lang as 'fr', `islam/coran/juz/${j.juz}`)}
                className="group flex h-full flex-col items-center rounded-panel border border-line/50 bg-paper/60 px-2 py-3 text-center transition-colors hover:border-forest-600 hover:bg-forest-50"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-forest-800 text-xs font-semibold text-ivory">
                  {lang === 'ar' ? toArabicDigits(j.juz) : j.juz}
                </span>
                <span lang="ar" dir="rtl" className="mt-1.5 line-clamp-1 font-arabic text-sm leading-snug text-ink/80">
                  {j.nameAr}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <ol className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {indexData.map((surah) => (
          <li key={surah.surah}>
            <Link
              href={localePath(lang as 'fr', `islam/coran/${surah.surah}`)}
              className="group flex h-full items-center gap-3 rounded-panel border border-line/50 bg-paper/60 p-3 transition-colors hover:border-forest-600 hover:bg-forest-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest-800 text-sm font-semibold text-ivory">
                {surah.surah}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink group-hover:text-forest-800">{surah.nameFr}</span>
                {lang !== 'ar' && (
                  <span className="block truncate text-xs italic text-muted">
                    {lang === 'en' ? (surah as { nameMeaningEn?: string }).nameMeaningEn : SURAH_NAME_MEANINGS_FR[surah.surah]}
                  </span>
                )}
                <span lang="ar" dir="rtl" className="block truncate font-arabic text-base leading-snug text-ink/80">
                  {surah.nameAr.replace(/^سُورَةُ\s*/, '')}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {surah.verseCount} {labels.verses} · {surah.revelation === 'Meccan' ? labels.meccan : labels.medinan}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}
