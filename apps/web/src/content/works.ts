// Registre des ouvrages lisibles dans la liseuse. Un ouvrage = un corpus structure en
// pages numérotées, groupées en sections. Jawāhir al-Maʿānī est le premier ; tout texte
// validé (poésie, manuscrits numérisés) rejoindra ce registre avec le même contrat.

export type WorkPassage = {
  ar: string
  fr: string
  tr?: string
}

export type WorkPage = {
  page: number
  section: string
  fr: string
  ar: string
  passages?: WorkPassage[]
  passagesMethod?: string
  translitMethod?: string
}

export type WorkIndexEntry = {
  page: number
  section: string
  chars: number
  hasAr: boolean
}

export type WorkMeta = {
  work: string
  workAr: string
  author: string
  translator: string
  pages: number
  sections: string[]
}

export type WorkDef = {
  slug: string
  meta: WorkMeta
  loadIndex: () => Promise<{ meta: WorkMeta; pages: WorkIndexEntry[] }>
  loadPage: (n: number) => Promise<WorkPage | null>
}

export const works: Record<string, WorkDef> = {
  'jawahir-al-maani': {
    slug: 'jawahir-al-maani',
    meta: {
      work: 'Jawāhir al-Maʿānī',
      workAr: 'جواهر المعاني',
      author: 'Sidi Ali Harazem Berrada',
      translator: 'Abdelaziz Benabdellah',
      pages: 155,
      sections: [],
    },
    loadIndex: async () => (await import('@/content/jawahir/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/jawahir/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
}

export function getWork(slug: string): WorkDef | null {
  return works[slug] ?? null
}
