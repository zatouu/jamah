import type { ContentKind } from '@/content/editorial-spec'
import hadithIndex from '@/content/hadiths/index.json'

/** Client du Search Service (côté serveur uniquement). Renvoie null si le service est absent ou indisponible. */

export const MARK_START = '\ue000'
export const MARK_END = '\ue001'

export type SearchHit = {
  id: string
  kind: 'page' | 'document' | 'passage' | 'poem' | 'video' | 'quran' | 'hadith'
  title: string
  snippet: string
  lang: string
  url?: string | null
  anchor?: string | null
  author?: string | null
  work?: string | null
  source_nature?: 'documented' | 'testimony' | 'community' | 'interpretation' | 'jamah' | null
  refs: string[]
  match: 'lexical' | 'semantic' | 'both'
}

export type SearchResult = { query: string; mode: 'hybrid' | 'lexical'; total: number; hits: SearchHit[] }

export const hitKindLabel: Record<SearchHit['kind'], ContentKind> = {
  page: 'article',
  document: 'document',
  passage: 'extract',
  poem: 'poem',
  video: 'video',
  quran: 'reference',
  hadith: 'reference',
}

export async function searchLibrary(query: string, limit = 20, kind?: string, locale?: string): Promise<SearchResult | null> {
  const base = process.env.SEARCH_API_URL
  if (!base || !query) return null
  try {
    const url = new URL('/v1/search', base)
    url.searchParams.set('q', query)
    url.searchParams.set('limit', String(limit))
    if (kind) url.searchParams.set('kind', kind)
    if (locale) url.searchParams.set('locale', locale)
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
    return res.ok ? ((await res.json()) as SearchResult) : null
  } catch {
    return null
  }
}

/** Découpe un extrait en segments à surligner, sans jamais interpréter de HTML. */
export function splitHighlights(snippet: string): { text: string; mark: boolean }[] {
  const parts: { text: string; mark: boolean }[] = []
  for (const chunk of snippet.split(MARK_START)) {
    const end = chunk.indexOf(MARK_END)
    if (end === -1) {
      if (chunk) parts.push({ text: chunk, mark: false })
      continue
    }
    if (end > 0) parts.push({ text: chunk.slice(0, end), mark: true })
    const rest = chunk.slice(end + 1)
    if (rest) parts.push({ text: rest, mark: false })
  }
  return parts
}

/** N'accepte que les liens internes ou http(s) venant de l'index. */
export function safeHitHref(url: string | null | undefined, anchor?: string | null): string | null {
  if (!url) return null
  if (!url.startsWith('/') && !/^https?:\/\//i.test(url)) return null
  if (url.startsWith('//')) return null
  return anchor ? `${url}#${encodeURIComponent(anchor)}` : url
}

/** Déduit la cible de lecture depuis l'identifiant (ex. quran:17:23-30 → islam/coran/17 ancre v23). */
export function deriveReadingTarget(hit: { id: string }): { path: string; anchor: string | null; query?: string } | null {
  const quran = hit.id.match(/^quran:(\d+):(\d+)(?:-(\d+))?/)
  if (quran) {
    const query = quran[3] && Number(quran[3]) > Number(quran[2]) ? `passage=${quran[2]}-${quran[3]}` : undefined
    return { path: `islam/coran/${quran[1]}`, anchor: `v${quran[2]}`, query }
  }
  const hadith = hit.id.match(/^hadith:(bukhari|muslim):(\d+(?:\.\d+)?)$/)
  if (hadith) {
    const number = Math.floor(Number(hadith[2]))
    const sections = hadithIndex[hadith[1] as keyof typeof hadithIndex]?.sections ?? []
    // Le hadith vit dans le livre dont la borne couvre son numéro, ou le dernier livre
    // commençant avant lui (trous de bornes des métadonnées sources — cf. export).
    const home = sections.find((s) => s.first <= number && number <= s.last)
      ?? [...sections].reverse().find((s) => s.last < number)
    if (home) return { path: `islam/hadiths/${hadith[1]}/${home.n}`, anchor: `h${number}` }
  }
  const jawahir = hit.id.match(/^yawahir-maani:p(\d+)$/)
  if (jawahir) {
    return { path: `bibliotheque/ouvrages/jawahir-al-maani/${Number(jawahir[1])}`, anchor: null }
  }
  const diwan = hit.id.match(/^diwan:([a-z0-9-]+):(\d+):(\d+)/)
  if (diwan) {
    return { path: `bibliotheque/ouvrages/${diwan[1]}/${Number(diwan[2])}`, anchor: null }
  }
  return null
}
