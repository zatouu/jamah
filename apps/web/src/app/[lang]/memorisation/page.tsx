import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/i18n/config'
import { HifzHub } from '@/components/hifz/hub'
import { hifzLabels } from '@/lib/hifz/labels'
import indexData from '@/content/quran/index.json'

type Params = { params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return [{ lang: 'fr' }, { lang: 'ar' }, { lang: 'en' }]
}

export const metadata: Metadata = {
  title: 'Mémorisation',
  description: 'Apprendre le Coran verset par verset, à son rythme — espace personnel de mémorisation.',
}

export default async function MemorisationPage({ params }: Params) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const labels = hifzLabels(lang)
  const surahIndex = indexData.map((s) => ({ surah: s.surah, nameFr: s.nameFr, nameAr: s.nameAr, verseCount: s.verseCount }))

  return (
    <div className="container-page max-w-4xl pb-16">
      <div className="pt-6">
        <HifzHub locale={lang} labels={labels} surahIndex={surahIndex} />
      </div>
    </div>
  )
}
