import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isLocale } from '@/i18n/config'
import { getSiteContent } from '@/content/site-content'
import { Breadcrumb } from '@/components/breadcrumb'
import { SearchForm } from '@/components/search-form'
import { SourceNatureBadge } from '@/components/rubric/rubric-parts'
import type { Dictionary } from '@/i18n/dictionaries/fr'
import { primaryNav } from '@/lib/navigation'
import { localePath } from '@/lib/paths'
import { hitKindLabel, safeHitHref, searchLibrary, splitHighlights, type SearchHit, type SearchResult, deriveReadingTarget } from '@/lib/search'
import { localizedAlternates } from '@/lib/site'

/**
 * Recherche hybride (mot à mot + sens) via le Search Service.
 * Si le service est absent ou indisponible, la page l'annonce et propose de parcourir les rubriques.
 */
type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ q?: string | string[]; kind?: string | string[] }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang)) return {}
  return {
    title: (await getSiteContent(lang)).dict.searchPage.title,
    robots: { index: false, follow: true },
    alternates: localizedAlternates(lang, 'bibliotheque/recherche'),
  }
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const { dict } = await getSiteContent(lang)
  const raw = (await searchParams).q
  const query = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 200) ?? ''
  const rawKind = (await searchParams).kind
  const kindParam = String(Array.isArray(rawKind) ? rawKind[0] : rawKind ?? '')
  const kindFilter = ['quran', 'hadith', 'passage', 'poem'].includes(kindParam) ? kindParam : ''
  const result = await searchLibrary(query, 20, kindFilter || undefined, lang)

  return (
    <div className="container-page py-8 md:py-12">
      <Breadcrumb
        items={[
          { label: dict.home, href: localePath(lang) },
          { label: dict.sections.bibliotheque.label, href: localePath(lang, 'bibliotheque') },
          { label: dict.sections.bibliotheque.children.recherche },
        ]}
        label={dict.a11y.breadcrumb}
      />
      <h1 className="mt-6 font-display text-3xl text-forest-900 md:text-[2.6rem]">{dict.searchPage.title}</h1>
      <div className="mt-6 max-w-3xl">
        <SearchForm locale={lang} dict={dict} defaultValue={query} withSuggestions />
      </div>

      {result && (
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Corpus">
          {(['quran', 'hadith', 'passage', 'poem'] as const).map((kind) => {
            const active = !kindFilter || kindFilter === kind
            const solo = kindFilter === kind
            const href = `?q=${encodeURIComponent(query)}${solo ? '' : `&kind=${kind}`}`
            return (
              <Link
                key={kind}
                href={href}
                aria-pressed={active}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                  active ? 'border-forest-700 bg-forest-800 text-ivory' : 'border-line bg-paper/70 text-ink/70 hover:border-forest-600'
                }`}
              >
                {CORPUS_LABELS[kind][lang as 'fr' | 'ar' | 'en'] ?? CORPUS_LABELS[kind].fr}
              </Link>
            )
          })}
        </div>
      )}

      <section aria-live="polite" className="mt-8 max-w-3xl">
        {result ? (
          <SearchResults result={result} dict={dict} lang={lang} />
        ) : (
          <div className="rounded-card bg-paper p-6 shadow-soft ring-1 ring-line/60">
            {query && (
              <p className="text-sm text-muted">
                {dict.searchPage.yourQuery} : <q className="font-medium text-ink">{query}</q>
              </p>
            )}
            <h2 className="mt-2 font-display text-xl text-forest-900">{dict.searchPage.comingTitle}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{dict.searchPage.comingBody}</p>
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-ochre rtl:tracking-normal">{dict.searchPage.browse}</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {primaryNav.map((slug) => (
            <li key={slug}>
              <Link href={localePath(lang, slug)} className="inline-block rounded-full border border-line bg-paper px-4 py-2 text-sm text-ink/80 hover:border-forest-600 hover:text-forest-800">
                {dict.sections[slug].label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function SearchResults({ result, dict, lang }: { result: SearchResult; dict: Dictionary; lang: string }) {
  const t = dict.searchPage
  if (!result.hits.length) {
    return (
      <div className="rounded-card bg-paper p-6 shadow-soft ring-1 ring-line/60">
        <h2 className="font-display text-xl text-forest-900">{t.noResultsTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t.noResultsBody}</p>
        <p className="mt-3 text-xs text-muted">{t.exactHint}</p>
      </div>
    )
  }
  // Regroupement par source : le Coran ne doit jamais être invisible derrière les hadiths,
  // bien plus nombreux. L'Écriture d'abord, puis la Tradition, puis le reste.
  const KIND_ORDER: Array<SearchHit['kind']> = ['quran', 'hadith']
  const kinds: Array<SearchHit['kind']> = [...new Set(result.hits.map((hit) => hit.kind))]
  const grouped = kinds.length > 1
  return (
    <>
      <p className="text-sm text-muted">{t.results.replace('{n}', String(result.total))}</p>
      {grouped ? (
        KIND_ORDER.filter((kind) => kinds.includes(kind)).concat(kinds.filter((kind) => !KIND_ORDER.includes(kind))).map((kind) => (
          <section key={kind} className="mt-6">
            <h2 className="border-b border-line/70 pb-2 font-display text-lg text-forest-900">
              {dict.contentKinds[hitKindLabel[kind]] ?? kind}
            </h2>
            <ol className="mt-3 space-y-3">
              {result.hits.filter((hit) => hit.kind === kind).map((hit) => (
                <li key={hit.id}>
                  <ResultCard hit={hit} dict={dict} lang={lang} />
                </li>
              ))}
            </ol>
          </section>
        ))
      ) : (
        <ol className="mt-4 space-y-3">
          {result.hits.map((hit) => (
            <li key={hit.id}>
              <ResultCard hit={hit} dict={dict} lang={lang} />
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-xs text-muted">{t.exactHint}</p>
    </>
  )
}

function ResultCard({ hit, dict, lang }: { hit: SearchHit; dict: Dictionary; lang: string }) {
  const derived = deriveReadingTarget(hit)
  const href = safeHitHref(hit.url, hit.anchor) ?? (derived ? localePath(lang as never, derived.path) + (derived.query ? `?${derived.query}` : '') + (derived.anchor ? `#${derived.anchor}` : '') : null)
  const isArabic = hit.lang === 'ar'
  const title = <span className="font-display text-lg text-forest-900">{hit.title}</span>
  return (
    <article className="rounded-card bg-paper p-5 shadow-soft ring-1 ring-line/60 transition hover:ring-forest-600/30">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-forest-50 px-2.5 py-0.5 text-forest-800">{dict.contentKinds[hitKindLabel[hit.kind]]}</span>
        {hit.source_nature && <SourceNatureBadge nature={hit.source_nature} dict={dict} />}
        {hit.match === 'semantic' && <span className="rounded-full bg-ochre-soft px-2.5 py-0.5 text-ochre">{dict.searchPage.semanticMatch}</span>}
      </div>
      <h3 className="mt-2" lang={hit.lang} dir={isArabic ? 'rtl' : undefined}>
        {href ? (
          href.startsWith('/') ? <Link href={href} className="hover:underline">{title}</Link> : <a href={href} target="_blank" rel="noopener noreferrer" className="hover:underline">{title}</a>
        ) : title}
      </h3>
      {(hit.author || hit.work) && <p className="mt-1 text-sm text-muted">{[hit.author, localizeWork(hit.work, lang)].filter(Boolean).join(' · ')}</p>}
      <p className={`mt-2 leading-relaxed text-ink/85 ${isArabic ? 'font-arabic text-lg' : 'text-sm'}`} lang={hit.lang} dir={isArabic ? 'rtl' : undefined}>
        {splitHighlights(hit.snippet).map((part, i) =>
          part.mark ? <mark key={i} className="rounded bg-ochre-soft px-0.5 text-ink">{part.text}</mark> : <span key={i}>{part.text}</span>,
        )}
      </p>
      {hit.refs.length > 0 && <p className="mt-2 text-xs text-muted" dir="auto">{formatRefs(hit.refs, lang)}</p>}
    </article>
  )
}

const CORPUS_LABELS: Record<'quran' | 'hadith' | 'passage' | 'poem', Record<'fr' | 'ar' | 'en', string>> = {
  quran: { fr: 'Coran', ar: 'القرآن', en: 'Quran' },
  hadith: { fr: 'Hadiths', ar: 'الحديث', en: 'Hadiths' },
  passage: { fr: 'Ouvrages', ar: 'المؤلفات', en: 'Works' },
  poem: { fr: 'Poésie', ar: 'الشعر', en: 'Poetry' },
}

const WORK_LABELS: Record<string, Record<'fr' | 'ar' | 'en', string>> = {
  Coran: { fr: 'Coran', ar: 'القرآن الكريم', en: 'Quran' },
  'Sahih al-Bukhari': { fr: 'Sahih al-Bukhari', ar: 'صحيح البخاري', en: 'Sahih al-Bukhari' },
  'Sahih Muslim': { fr: 'Sahih Muslim', ar: 'صحيح مسلم', en: 'Sahih Muslim' },
}

function localizeWork(work: string | null | undefined, lang: string): string | null | undefined {
  if (!work) return work
  const labels = WORK_LABELS[work]
  return labels ? (labels[lang as 'fr' | 'ar' | 'en'] ?? labels.fr) : work
}

const REF_KEYS: Record<string, Record<'fr' | 'ar' | 'en', string>> = {
  sourate: { fr: 'sourate', ar: 'سورة', en: 'surah' },
  versets: { fr: 'versets', ar: 'آيات', en: 'verses' },
  ruku: { fr: 'rukûʿ', ar: 'ركوع', en: 'ruku' },
  juz: { fr: 'juz', ar: 'جزء', en: 'juz' },
  revelation: { fr: 'révélation', ar: 'النزول', en: 'revelation' },
  livre: { fr: 'livre', ar: 'كتاب', en: 'book' },
  hadith: { fr: 'hadith', ar: 'حديث', en: 'hadith' },
  recueil: { fr: 'recueil', ar: 'ديوان', en: 'collection' },
  poeme: { fr: 'poème', ar: 'قصيدة', en: 'poem' },
  vers: { fr: 'vers', ar: 'أبيات', en: 'verses' },
}

const REF_VALUES: Record<string, Record<'fr' | 'ar' | 'en', string>> = {
  meccan: { fr: 'mecquoise', ar: 'مكية', en: 'Meccan' },
  medinan: { fr: 'médinoise', ar: 'مدنية', en: 'Medinan' },
  'diwan1-taysir': { fr: 'Taysîr al-Wusûl', ar: 'تيسير الوصول', en: 'Taysir al-Wusul' },
  'diwan2-iksir': { fr: 'Iksîr as-Saʿâdât', ar: 'إكسير السعادات', en: "Iksir as-Sa'adat" },
  'diwan3-salwat': { fr: 'Salwat ash-Shujūn', ar: 'سلوة الشجون', en: 'Salwat ash-Shujun' },
  'diwan4-awthaq': { fr: 'Awthaq al-ʿUrā', ar: 'أوثق العرى', en: 'Awthaq al-Ura' },
  'diwan5-shifa': { fr: 'Shifâ al-Asqâm', ar: 'شفاء الأسقام', en: 'Shifa al-Asqam' },
  'diwan6-manasik': { fr: 'Manâsik Ahl al-Widâd', ar: 'مناسك أهل الوداد', en: 'Manasik Ahl al-Widad' },
  'kanz-al-arifin': { fr: 'Kanz al-ʿÂrifîn', ar: 'كنز العارفين', en: 'Kanz al-Arifin' },
  'nur-al-haqq': { fr: 'Nûr al-Haqq', ar: 'نور الحق', en: 'Nur al-Haqq' },
  'sayr-al-qalb': { fr: 'Sayr al-Qalb', ar: 'سير القلب', en: 'Sayr al-Qalb' },
}

function formatRefs(refs: string[], lang: string): string {
  const locale = (['fr', 'ar', 'en'].includes(lang) ? lang : 'fr') as 'fr' | 'ar' | 'en'
  return refs
    .map((ref) => {
      const separator = ref.indexOf(':')
      if (separator === -1) return ref
      const key = ref.slice(0, separator)
      const value = ref.slice(separator + 1)
      const label = REF_KEYS[key]?.[locale] ?? key
      const display = REF_VALUES[value]?.[locale] ?? value
      return `${label} ${display}`
    })
    .join(' · ')
}
